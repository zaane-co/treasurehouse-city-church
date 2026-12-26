"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { clock } from "@/lib/sermon-view";
import { saveSermonPosition } from "@/app/app/media/actions";

/* The small part of YouTube's IFrame Player API this uses. */
type YTPlayer = {
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      host?: string;
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: { onStateChange?: (e: { data: number }) => void; onReady?: () => void };
    },
  ) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
};
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoading: Promise<YTNamespace> | null = null;

/** Loads YouTube's player script once, and only after someone presses play. */
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiLoading ??= new Promise<YTNamespace>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 10000);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      clearTimeout(timer);
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error("blocked"));
    };
    document.head.appendChild(script);
  }).catch((e) => {
    apiLoading = null;
    throw e;
  });
  return apiLoading;
}

/** How often to save the place while playing, in milliseconds. */
const SAVE_EVERY = 10000;

/**
 * A sermon's video (roadmap 1.10). Until play is pressed it is only YouTube's picture, so nothing
 * is loaded from YouTube and nobody is tracked; then YouTube's privacy-enhanced player starts in
 * place. With `sermonId` it saves where the member is (every 10 seconds, on pause and when they
 * leave), and `startAt` picks up from there.
 */
export function SermonPlayer({
  videoId,
  thumbnailUrl,
  title,
  sermonId,
  startAt = 0,
}: {
  videoId: string;
  thumbnailUrl: string;
  title: string;
  sermonId?: string;
  startAt?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    if (!started) return;
    let player: YTPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let lastSaved = -1;
    let gone = false;

    const save = () => {
      if (!sermonId || !player) return;
      let position: number, duration: number;
      try {
        position = player.getCurrentTime();
        duration = player.getDuration();
      } catch {
        return;
      }
      if (!Number.isFinite(position) || Math.round(position) === lastSaved) return;
      lastSaved = Math.round(position);
      void saveSermonPosition(sermonId, position, duration || null);
    };
    const onHide = () => document.visibilityState === "hidden" && save();

    loadApi()
      .then((YT) => {
        if (gone || !box.current) return;
        const target = document.createElement("div");
        box.current.replaceChildren(target);
        player = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          playerVars: { autoplay: 1, start: Math.floor(startAt), rel: 0, playsinline: 1, modestbranding: 1 },
          events: {
            onReady: () => setReady(true),
            onStateChange: (e) => {
              if (e.data === YT.PlayerState.PLAYING) {
                timer ??= setInterval(save, SAVE_EVERY);
              } else {
                if (timer) clearInterval(timer);
                timer = null;
                if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) save();
              }
            },
          },
        });
      })
      // YouTube's script couldn't load (blocked or slow): play the plain embed, without saving the place.
      .catch(() => !gone && setPlain(true));

    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      gone = true;
      save();
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
      try {
        player?.destroy();
      } catch {}
    };
  }, [started, videoId, sermonId, startAt]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-3xl bg-black">
      {plain ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1${startAt ? `&start=${Math.floor(startAt)}` : ""}`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <div ref={box} className="absolute inset-0 h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
      )}
      {!ready && !plain && (
        <button
          type="button"
          onClick={() => setStarted(true)}
          disabled={started}
          className="group absolute inset-0 flex items-center justify-center"
          aria-label={startAt ? `Resume ${title} from ${clock(startAt)}` : `Play ${title}`}
        >
          {/* YouTube's own picture of the video; next/image would need YouTube allowed in the config. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnailUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-linear-to-t from-black/60 via-black/10 to-transparent" />
          <span className="relative flex flex-col items-center gap-3">
            <span
              className={`flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg transition-transform group-hover:scale-105 lg:h-20 lg:w-20 ${
                started ? "animate-pulse" : ""
              }`}
            >
              <Play className="ml-1 h-7 w-7 fill-current lg:h-8 lg:w-8" aria-hidden />
            </span>
            {startAt > 0 && (
              <span className="rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white">Resume from {clock(startAt)}</span>
            )}
          </span>
        </button>
      )}
    </div>
  );
}
