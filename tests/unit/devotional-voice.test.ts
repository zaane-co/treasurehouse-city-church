import { describe, expect, it, vi } from "vitest";
import {
  handlers,
  joinMp3,
  PermanentError,
  sayReference,
  voiceParagraphs,
  voiceParts,
  type Context,
  type Job,
} from "../../supabase/functions/jobs-worker/worker";

const ID = "de000000-0000-4000-8000-000000000001";
const job: Job = { id: "j1", organization_id: null, kind: "devotional.voice", payload: { devotional_id: ID }, attempts: 1, max_attempts: 5 };
const words = {
  organization_id: "org1",
  title: "Grace & peace",
  verse: "The LORD is my shepherd.",
  reference: "Psalm 23:1",
  body: "First paragraph.\n\nSecond <b>paragraph</b>.",
  prayer: "Lord, lead me.",
  words: "w1",
  audio_key: null as string | null,
  ready: false,
};

function setup({
  prep = words as Record<string, unknown>,
  saved = { saved: true, audio_key: null as string | null },
  status = 200,
}: { prep?: Record<string, unknown>; saved?: { saved: boolean; audio_key: string | null }; status?: number } = {}) {
  const rpc = vi.fn(async (fn: string) => ({ data: fn === "prepare_devotional_voice" ? prep : saved, error: null }));
  const azure = vi.fn(async () => new Response(status === 200 ? new Uint8Array([1, 2, 3]) : "no", { status }));
  const storage = { publicUrl: "https://files.test", put: vi.fn(async () => {}), remove: vi.fn(async () => {}) };
  const ctx = {
    db: { rpc },
    voice: { key: "secret", region: "southafricanorth", name: "en-NG-EzinneNeural" },
    storage,
    fetch: azure,
  } as unknown as Context;
  const run = () => handlers["devotional.voice"](job, ctx);
  const savedWith = () => (rpc.mock.calls as unknown[][]).find((c) => c[0] === "save_devotional_voice")?.[1] as Record<string, string>;
  return { ctx, rpc, azure, storage, run, savedWith };
}

describe("reading a devotional aloud", () => {
  it("asks Azure once, stores the file and links it", async () => {
    const t = setup();
    expect(await t.run()).toMatchObject({ made: true });
    const [url, init] = t.azure.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://southafricanorth.tts.speech.microsoft.com/cognitiveservices/v1");
    expect(init.body).toContain('<voice name="en-NG-EzinneNeural"><p>Grace &amp; peace</p>');
    expect(init.body).toContain('xml:lang="en-NG"');
    expect(init.body).toContain("<p>Second &lt;b&gt;paragraph&lt;/b&gt;.</p><p>Prayer</p><p>Lord, lead me.</p>");
    expect(t.azure).toHaveBeenCalledTimes(1);
    const { p_key: key, p_url, p_words } = t.savedWith();
    expect(key).toMatch(new RegExp(`^public/org1/devotional_voice/${ID}-[0-9a-f]{12}\\.mp3$`));
    expect(p_url).toBe(`https://files.test/${key}`);
    expect(p_words).toBe("w1");
    expect(t.storage.put).toHaveBeenCalledWith(key, new Uint8Array([1, 2, 3]), "audio/mpeg");
    expect(t.storage.remove).not.toHaveBeenCalled();
  });

  it("doesn't pay twice for the same words", async () => {
    const first = setup();
    await first.run();
    const key = first.savedWith().p_key;

    // Taken down and approved again: the file is still there, so only the link is put back.
    const again = setup({ prep: { ...words, audio_key: key }, saved: { saved: true, audio_key: key } });
    expect(await again.run()).toMatchObject({ made: false });
    expect(again.azure).not.toHaveBeenCalled();
    expect(again.savedWith().p_key).toBe(key);
    expect(again.storage.remove).not.toHaveBeenCalled();

    const ready = setup({ prep: { ...words, audio_key: key, ready: true } });
    expect(await ready.run()).toEqual({ skipped: "already read by this voice" });
    expect(ready.savedWith()).toBeUndefined();
  });

  it("makes a new file when the voice changes, and removes the old one", async () => {
    const t = setup({ prep: { ...words, audio_key: "old", ready: true }, saved: { saved: true, audio_key: "old" } });
    await t.run();
    expect(t.azure).toHaveBeenCalledTimes(1);
    expect(t.storage.remove).toHaveBeenCalledWith("old");
  });

  it("removes its own file when the words changed meanwhile", async () => {
    const t = setup({ prep: { ...words, audio_key: "old" }, saved: { saved: false, audio_key: "old" } });
    expect(await t.run()).toEqual({ skipped: "changed while it was being read" });
    expect(t.storage.remove).toHaveBeenCalledTimes(1);
    expect(t.storage.remove).toHaveBeenCalledWith(t.savedWith().p_key);
  });

  it("skips without Azure, and for one taken down", async () => {
    const t = setup();
    expect(await handlers["devotional.voice"](job, { ...t.ctx, voice: undefined })).toEqual({ skipped: "the voice service is not set up" });
    expect(t.rpc).not.toHaveBeenCalled();
    expect(await setup({ prep: { skip: "not approved any more" } }).run()).toEqual({ skipped: "not approved any more" });
  });

  it.each([429, 500, 503])("tries again after a %i", async (status) => {
    const t = setup({ status });
    const failure = await t.run().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(PermanentError);
    expect(t.storage.put).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403])("gives up after a %i, without naming the key", async (status) => {
    const failure = (await setup({ status }).run().catch((e: unknown) => e)) as Error;
    expect(failure).toBeInstanceOf(PermanentError);
    expect(failure.message).not.toContain("secret");
  });

  it("drops characters XML doesn't allow, which would make Azure refuse the whole text", async () => {
    const t = setup({ prep: { ...words, body: "Pasted\u000b text\u0000 🙏" } });
    await t.run();
    expect((t.azure.mock.calls[0] as unknown as [string, RequestInit])[1].body).toContain("<p>Pasted text 🙏</p>");
  });
});

describe("sayReference", () => {
  it.each([
    ["Psalm 23:1", "Psalm chapter 23, verse 1"],
    ["1 Peter 5:7-8", "First Peter chapter 5, verses 7 to 8"],
    ["Lamentations 3:22–23", "Lamentations chapter 3, verses 22 to 23"],
    ["John 3:16-4:2", "John chapter 3, verse 16, to chapter 4, verse 2"],
    ["Romans 8:28; 2 Timothy 1:7", "Romans chapter 8, verse 28; Second Timothy chapter 1, verse 7"],
    ["Psalm 23", "Psalm 23"],
  ])("%s", (written, said) => expect(sayReference(written)).toBe(said));
});

describe("splitting a long devotional", () => {
  it("reads the parts in order and leaves out empty ones", () => {
    expect(voiceParagraphs({ ...words, prayer: "One.\r\n\r\nTwo\nlines." })).toEqual([
      "Grace & peace",
      "The LORD is my shepherd.",
      "Psalm chapter 23, verse 1",
      "First paragraph.",
      "Second <b>paragraph</b>.",
      "Prayer",
      "One.",
      "Two lines.",
    ]);
  });

  it("keeps whole paragraphs together, within the limit", () => {
    expect(voiceParts(["aaaa", "bbbb", "cccc"], 8)).toEqual([["aaaa", "bbbb"], ["cccc"]]);
  });

  it("splits a paragraph over the limit between sentences, losing no words", () => {
    const long = Array.from({ length: 900 }, (_, i) => `Sentence ${i} is here.`).join(" ");
    const parts = voiceParts(["Title", long, "x".repeat(6000)]);
    expect(parts.every((p) => p.join("").length <= 5000)).toBe(true);
    expect(parts.flat().join(" ").replace(/\s/g, "")).toBe(`Title${long}${"x".repeat(6000)}`.replace(/\s/g, ""));
    expect(parts[0].at(-1)).toMatch(/\.$/);
  });

  it("joins the pieces without the frames that state one piece's length", () => {
    const tagged = new Uint8Array(290).fill(7);
    tagged.set(new TextEncoder().encode("Info"), 13);
    expect(joinMp3([tagged])).toHaveLength(290);
    expect(joinMp3([tagged, new Uint8Array([1, 2]), tagged])).toEqual(new Uint8Array([7, 7, 1, 2, 7, 7]));
  });
});
