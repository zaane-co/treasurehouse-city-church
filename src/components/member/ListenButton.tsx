"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Headphones, Pause, Play, RotateCcw } from "lucide-react";
import { speechChunks } from "@/lib/speech-chunks";

const RATES = [0.8, 1, 1.25, 1.5] as const;
const noSubscribe = () => () => {};

/** Picks a clear English voice, preferring Nigerian, then British, then any English. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "en-NG") ??
    voices.find((v) => v.lang === "en-GB") ??
    voices.find((v) => v.lang.startsWith("en"))
  );
}

/**
 * Reads the devotional aloud with the phone's own speech reader: nothing to download, and it
 * works offline. Hidden on browsers that can't speak.
 */
export function ListenButton({ text }: { text: string }) {
  const supported = useSyncExternalStore(noSubscribe, () => "speechSynthesis" in window, () => false);
  const [status, setStatus] = useState<"idle" | "playing" | "paused" | "done">("idle");
  const [rate, setRate] = useState<number>(1);
  const [progress, setProgress] = useState(0);
  const chunks = useRef<string[]>([]);
  const index = useRef(0);
  const session = useRef(0);

  // Stop reading when the screen is left.
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  if (!supported) return null;

  function total() {
    return chunks.current.reduce((n, c) => n + c.length, 0) || 1;
  }

  function speakFrom(start: number, speed: number) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const mine = ++session.current;
    if (!chunks.current.length) chunks.current = speechChunks(text);
    index.current = start;
    const voice = pickVoice();
    const before = (i: number) => chunks.current.slice(0, i).reduce((n, c) => n + c.length, 0);

    for (let i = start; i < chunks.current.length; i++) {
      const u = new SpeechSynthesisUtterance(chunks.current[i]);
      u.rate = speed;
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "en-GB";
      u.onstart = () => {
        if (session.current !== mine) return;
        index.current = i;
        setProgress(before(i) / total());
      };
      u.onboundary = (e) => {
        if (session.current === mine) setProgress((before(i) + e.charIndex) / total());
      };
      u.onend = () => {
        if (session.current !== mine) return;
        if (i === chunks.current.length - 1) {
          setProgress(1);
          setStatus("done");
        }
      };
      synth.speak(u);
    }
    setStatus("playing");
  }

  function toggle() {
    const synth = window.speechSynthesis;
    if (status === "playing") {
      synth.pause();
      setStatus("paused");
    } else if (status === "paused") {
      synth.resume();
      setStatus("playing");
    } else {
      setProgress(0);
      speakFrom(0, rate);
    }
  }

  function changeRate(next: number) {
    setRate(next);
    // A new speed takes effect from the start of the current sentence.
    if (status === "playing" || status === "paused") speakFrom(index.current, next);
  }

  const Icon = status === "playing" ? Pause : status === "done" ? RotateCcw : Play;
  const label = status === "playing" ? "Pause" : status === "paused" ? "Resume" : status === "done" ? "Listen again" : "Listen";

  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-accent transition-transform active:scale-95"
        >
          <Icon className="h-5 w-5" fill={status === "playing" || status === "done" ? "none" : "currentColor"} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Headphones className="h-4 w-4 text-accent-ink" aria-hidden />
            {status === "idle" ? "Listen to today's devotional" : label === "Pause" ? "Reading aloud" : status === "paused" ? "Paused" : "Finished"}
          </p>
          <div
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-(--soft-3)"
            role="progressbar"
            aria-label="Listening progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className="h-full rounded-full bg-accent-dark transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-1 text-xs" role="group" aria-label="Reading speed">
        <span className="mr-1 text-muted">Speed</span>
        {RATES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => changeRate(r)}
            aria-pressed={rate === r}
            className={`min-h-8 rounded-lg px-2.5 font-semibold transition-colors ${
              rate === r ? "bg-navy text-accent" : "bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
            }`}
          >
            {r}×
          </button>
        ))}
      </div>
    </div>
  );
}
