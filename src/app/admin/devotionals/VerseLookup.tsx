"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { readPassages } from "@/app/app/bible-actions";
import { translations, verseWords, type Translation } from "@/lib/bible/passage";
import { formatRefs, parseRefs } from "@/lib/bible/ref";

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "filled"; title: string; translation: Translation }
  | { kind: "problem"; message: string };

/**
 * Fills a memory verse's words from its reference (roadmap 1.5): once the writer stops typing
 * "Isa 40:31", the KJV (or WEB) words appear. Words the writer typed themselves are never
 * replaced unless they ask.
 */
export function VerseLookup({
  reference,
  words,
  maxLength,
  disabled,
  onWords,
}: {
  reference: string;
  words: string;
  maxLength: number;
  disabled?: boolean;
  onWords: (words: string) => void;
}) {
  const [translation, setTranslation] = useState<Translation>("kjv");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // The last words we filled in: while the field still holds them, they're ours to replace.
  const filled = useRef<string | null>(null);
  const [filledWords, setFilledWords] = useState<string | null>(null);
  const latestWords = useRef(words);
  const request = useRef(0);
  useEffect(() => {
    latestWords.current = words;
  }, [words]);

  const ours = (current: string) => current.trim() === "" || current === filled.current;

  async function fill(t: Translation, force: boolean) {
    const refs = parseRefs(reference);
    if (refs.length === 0) return;
    const mine = ++request.current;
    setStatus({ kind: "loading" });
    const result = await readPassages(t, reference).catch(() => ({ error: "The verse couldn't be loaded. Try again." }));
    if (mine !== request.current) return; // a newer reference was typed meanwhile
    if ("error" in result) return setStatus({ kind: "problem", message: result.error });
    const text = verseWords(result.passages);
    if (!text) return setStatus({ kind: "problem", message: "That verse isn't in the Bible text. Check the reference." });
    if (text.length > maxLength) {
      return setStatus({ kind: "problem", message: "That passage is too long for a memory verse. Choose fewer verses." });
    }
    if (force || ours(latestWords.current)) {
      filled.current = text;
      setFilledWords(text);
      onWords(text);
    }
    setStatus({ kind: "filled", title: formatRefs(refs), translation: t });
  }

  // Shortly after the reference stops changing, look it up.
  useEffect(() => {
    if (disabled || parseRefs(reference).length === 0 || !ours(latestWords.current)) return;
    const timer = setTimeout(() => void fill(translation, false), 600);
    return () => clearTimeout(timer);
    // Only a new reference starts a lookup; the translation buttons fill straight away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, disabled]);

  if (disabled) return null;
  const readable = parseRefs(reference).length > 0;
  const ownWords = !(words.trim() === "" || words === filledWords);

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted" aria-live="polite">
      <span className="inline-flex items-center gap-1.5">
        <BookOpen className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
        Fill from
      </span>
      <span className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label="Translation">
        {(Object.keys(translations) as Translation[]).map((t) => (
          <button
            key={t}
            type="button"
            disabled={!readable || status.kind === "loading"}
            aria-pressed={translation === t}
            onClick={() => {
              setTranslation(t);
              void fill(t, !ownWords);
            }}
            className={`px-2 py-1 font-semibold transition disabled:opacity-50 ${
              translation === t ? "bg-navy text-accent" : "bg-card text-foreground hover:bg-surface"
            }`}
            title={translations[t].name}
          >
            {translations[t].short}
          </button>
        ))}
      </span>
      {status.kind === "loading" && (
        <span className="inline-flex items-center gap-1">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Looking it up
        </span>
      )}
      {status.kind === "filled" && !ownWords && (
        <span>
          {status.title}, {translations[status.translation].short}
        </span>
      )}
      {status.kind === "problem" && <span className="text-danger">{status.message}</span>}
      {!readable && reference.trim() !== "" && <span>Type a reference like Isaiah 40:31 to fill the words.</span>}
      {readable && ownWords && status.kind !== "loading" && (
        <button type="button" onClick={() => void fill(translation, true)} className="font-semibold text-accent-ink underline">
          Use the {translations[translation].short} words instead
        </button>
      )}
    </div>
  );
}
