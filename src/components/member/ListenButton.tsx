"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Headphones, LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import { pickVoice } from "@/lib/pick-voice";
import { speechChunks } from "@/lib/speech-chunks";

const RATES = [0.8, 1, 1.25, 1.5] as const;
const noSubscribe = () => () => {};

type Status = "idle" | "loading" | "playing" | "paused" | "done";

/** Reads text with the device's own speech reader: nothing to download, and it works offline. */
function useDeviceVoice(text: string) {
  const supported = useSyncExternalStore(noSubscribe, () => "speechSynthesis" in window, () => false);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const chunks = useRef<string[]>([]);
  const index = useRef(0);
  const session = useRef(0);

  useEffect(() => {
    // Browsers load their voices only when first asked, so ask before Play is pressed. Otherwise the
    // first press gets the default voice, often the most robotic one.
    window.speechSynthesis?.getVoices();
    // Stop reading when the screen is left.
    return () => window.speechSynthesis?.cancel();
  }, []);

  function speakFrom(start: number, rate: number, online = navigator.onLine) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const mine = ++session.current;
    if (!chunks.current.length) chunks.current = speechChunks(text);
    index.current = start;
    const voice = pickVoice(synth.getVoices(), online);
    const before = (i: number) => chunks.current.slice(0, i).reduce((n, c) => n + c.length, 0);
    const total = before(chunks.current.length) || 1;

    for (let i = start; i < chunks.current.length; i++) {
      const u = new SpeechSynthesisUtterance(chunks.current[i]);
      u.rate = rate;
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "en-GB";
      u.onstart = () => {
        if (session.current !== mine) return;
        index.current = i;
        setProgress(before(i) / total);
      };
      u.onboundary = (e) => {
        if (session.current === mine) setProgress((before(i) + e.charIndex) / total);
      };
      u.onend = () => {
        if (session.current === mine && i === chunks.current.length - 1) {
          setProgress(1);
          setStatus("done");
        }
      };
      u.onerror = (e) => {
        // Stopping it, as when the screen is left, also ends up here.
        if (session.current !== mine || e.error === "canceled" || e.error === "interrupted") return;
        // A voice that needs the internet can drop out part-way: carry on with one on the device.
        if (voice && !voice.localService) speakFrom(i, rate, false);
        else {
          session.current++;
          setStatus("idle");
        }
      };
      synth.speak(u);
    }
    setStatus("playing");
  }

  return {
    supported,
    status,
    progress,
    toggle(rate: number) {
      if (status === "playing") {
        window.speechSynthesis.pause();
        setStatus("paused");
      } else if (status === "paused") {
        window.speechSynthesis.resume();
        setStatus("playing");
      } else {
        setProgress(0);
        speakFrom(0, rate);
      }
    },
    /** A new speed takes effect from the start of the current sentence. */
    changeRate(rate: number) {
      if (status === "playing" || status === "paused") speakFrom(index.current, rate);
    },
  };
}

const titles: Record<Status, string> = {
  idle: "Listen to this devotional",
  loading: "Loading the reading",
  playing: "Reading aloud",
  paused: "Paused",
  done: "Finished",
};
const labels: Record<Status, string> = {
  idle: "Listen",
  loading: "Stop loading",
  playing: "Pause",
  paused: "Resume",
  done: "Listen again",
};

/**
 * Reads the devotional aloud. `audioUrl` is the church's voice file (roadmap 1.6). Without one, or
 * when it can't be loaded, the device's own voice reads `text`. Hidden when neither can be used.
 */
export function ListenButton({ text, audioUrl }: { text: string; audioUrl?: string }) {
  const device = useDeviceVoice(text);
  const audio = useRef<HTMLAudioElement>(null);
  const [fileStatus, setFileStatus] = useState<Status>("idle");
  const [fileProgress, setFileProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState<number>(1);

  // A sound file goes on playing after its element is gone, so stop it when the screen is left.
  useEffect(() => {
    const el = audio.current;
    return () => el?.pause();
  }, []);

  const usesFile = Boolean(audioUrl) && !(failed && device.supported);
  if (!usesFile && !device.supported) return null;
  const status = usesFile ? fileStatus : device.status;
  const progress = usesFile ? fileProgress : device.progress;

  function toggle() {
    const el = audio.current;
    if (!usesFile || !el) return device.toggle(rate);
    if (fileStatus === "playing" || fileStatus === "loading") return el.pause();
    if (fileStatus === "idle" && !navigator.onLine && device.supported) {
      setFailed(true);
      return device.toggle(rate);
    }
    if (el.error) el.load();
    setFailed(false);
    setFileStatus("loading");
    el.defaultPlaybackRate = rate;
    el.playbackRate = rate;
    // Why it couldn't play comes through onError.
    el.play().catch(() => {});
  }

  function changeRate(next: number) {
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
    if (!usesFile) device.changeRate(next);
  }

  const Icon = { idle: Play, loading: LoaderCircle, playing: Pause, paused: Play, done: RotateCcw }[status];

  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-4">
      {audioUrl && (
        <audio
          ref={audio}
          src={audioUrl}
          preload="none"
          onPlaying={() => setFileStatus("playing")}
          onWaiting={() => setFileStatus("loading")}
          onPause={(e) => !e.currentTarget.ended && setFileStatus(e.currentTarget.currentTime > 0 ? "paused" : "idle")}
          onEnded={() => {
            setFileProgress(1);
            setFileStatus("done");
          }}
          onTimeUpdate={(e) => {
            const { currentTime, duration } = e.currentTarget;
            if (duration > 0 && Number.isFinite(duration)) setFileProgress(currentTime / duration);
          }}
          onError={() => {
            setFailed(true);
            setFileProgress(0);
            setFileStatus("idle");
          }}
        />
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={labels[status]}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-navy text-accent transition-transform active:scale-95"
        >
          <Icon
            className={`h-5 w-5 ${status === "loading" ? "motion-safe:animate-spin" : ""}`}
            fill={status === "idle" || status === "paused" ? "currentColor" : "none"}
            aria-hidden
          />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Headphones className="h-4 w-4 text-accent-ink" aria-hidden />
            {titles[status]}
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
      {failed && status === "idle" && (
        <p role="status" className="text-xs leading-5 text-muted">
          {device.supported
            ? "That reading couldn't be loaded. Press play to hear it in your device's own voice."
            : "That reading couldn't be loaded. Check your connection and press play to try again."}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <span className="text-muted">{usesFile ? "Computer voice" : "Your device's voice"}</span>
        <div className="flex items-center gap-1" role="group" aria-label="Reading speed">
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
    </div>
  );
}
