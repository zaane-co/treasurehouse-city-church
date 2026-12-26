"use client";

import { useRef, useState } from "react";
import { BookOpen, Check, Copy, Loader2, X } from "lucide-react";
import { translations, type Passage, type Translation } from "@/lib/bible/passage";
import { chapterGroups, passageText, savedTranslation, TRANSLATION_KEY } from "@/lib/passage-view";
import { idbBookStore, passagesOnPhone } from "@/lib/saved-books";
import { readPassages } from "@/app/app/bible-actions";

type Loaded = { passages: Passage[] } | { error: string };

/**
 * A Bible reference the reader can tap to read the passage there and then (roadmap 1.5): a sheet
 * from the bottom on a phone, a panel on the right on a computer, in the KJV or the WEB. The
 * choice of translation stays on the phone. This week's books are kept on the phone too, so those
 * open at once, with or without a connection.
 */
export function PassageButton({ reference, children, className }: { reference: string; children: React.ReactNode; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [translation, setTranslation] = useState<Translation>("kjv");
  const [loaded, setLoaded] = useState<Partial<Record<Translation, Loaded>>>({});
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load(t: Translation) {
    setTranslation(t);
    if (loaded[t] && !("error" in loaded[t])) return;
    setBusy(true);
    try {
      const own = await passagesOnPhone(idbBookStore(), t, reference);
      const result: Loaded = own
        ? { passages: own }
        : navigator.onLine === false
          ? { error: `You're offline, and this passage isn't saved on this phone in the ${translations[t].short}. Try again when you're connected.` }
          : await readPassages(t, reference);
      setLoaded((prev) => ({ ...prev, [t]: result }));
    } catch {
      setLoaded((prev) => ({ ...prev, [t]: { error: "The passage couldn't be loaded. Check your connection and try again." } }));
    } finally {
      setBusy(false);
    }
  }

  function open() {
    dialog.current?.showModal();
    let t: Translation = "kjv";
    try {
      t = savedTranslation(localStorage.getItem(TRANSLATION_KEY));
    } catch {}
    void load(t);
  }

  function choose(t: Translation) {
    try {
      localStorage.setItem(TRANSLATION_KEY, t);
    } catch {}
    void load(t);
  }

  const current = loaded[translation];
  const passages = current && "passages" in current ? current.passages : null;

  async function copy() {
    if (!passages) return;
    const text = passages.map((p) => passageText(p.title, p.verses, translations[translation].short)).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={className ?? "font-semibold text-foreground underline decoration-(--soft-line) decoration-2 underline-offset-4 hover:decoration-accent-ink"}
      >
        {children}
      </button>
      <dialog
        ref={dialog}
        aria-label={`Read ${reference}`}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="mb-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-3xl bg-card p-0 text-foreground shadow-xl backdrop:bg-black/50 lg:my-0 lg:ml-auto lg:mr-0 lg:h-dvh lg:max-h-dvh lg:w-[460px] lg:rounded-none lg:rounded-l-3xl"
      >
        <div className="flex h-full max-h-[inherit] flex-col">
          <header className="flex flex-col gap-3 border-b border-(--soft-line) px-5 pb-4 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <BookOpen className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden />
                <p className="text-lg font-semibold leading-snug">{passages ? passages.map((p) => p.title).join("; ") : reference}</p>
              </div>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                aria-label="Close"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--soft-2) hover:bg-(--soft-3)"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div role="radiogroup" aria-label="Translation" className="inline-flex rounded-full bg-(--soft-2) p-1">
                {(Object.keys(translations) as Translation[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={translation === t}
                    title={translations[t].name}
                    onClick={() => choose(t)}
                    className={`min-h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
                      translation === t ? "bg-navy text-white" : "text-muted hover:text-foreground"
                    }`}
                  >
                    {translations[t].short}
                  </button>
                ))}
              </div>
              {passages && (
                <button
                  type="button"
                  onClick={copy}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted hover:bg-(--soft-2) hover:text-foreground"
                >
                  {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
                </button>
              )}
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
            {busy && !passages ? (
              <p className="flex items-center gap-2 py-8 text-sm text-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Opening the passage…
              </p>
            ) : current && "error" in current ? (
              <div className="flex flex-col items-start gap-3 py-6">
                <p className="text-sm text-muted">{current.error}</p>
                <button type="button" onClick={() => void load(translation)} className="rounded-xl bg-(--soft-2) px-4 py-2 text-sm font-semibold hover:bg-(--soft-3)">
                  Try again
                </button>
              </div>
            ) : passages ? (
              <div className={`flex flex-col gap-6 transition-opacity ${busy ? "opacity-50" : ""}`}>
                {passages.map((p, i) => (
                  <section key={i} className="flex flex-col gap-3">
                    {passages.length > 1 && <h3 className="text-sm font-semibold text-accent-ink">{p.title}</h3>}
                    {p.verses.length === 0 && <p className="text-sm text-muted">This passage isn&apos;t in the {translations[translation].short}.</p>}
                    {chapterGroups(p.verses).map((g, j) => (
                      <div key={g.chapter}>
                        {j > 0 && <p className="mb-2 mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Chapter {g.chapter}</p>}
                        <p className="text-[1.05rem] leading-8">
                          {g.verses.map((v) => (
                            <span key={v.verse}>
                              <sup className="mr-1 text-[0.7em] font-semibold text-accent-ink">{v.verse}</sup>
                              {v.text}{" "}
                            </span>
                          ))}
                        </p>
                      </div>
                    ))}
                  </section>
                ))}
                <p className="text-xs text-muted">{translations[translation].name}. Public domain.</p>
              </div>
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
