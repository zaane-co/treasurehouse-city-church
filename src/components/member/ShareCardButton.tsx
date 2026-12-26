"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImageIcon, Loader2, Share2, X } from "lucide-react";
import { cardFileName } from "@/lib/share-card";
import { drawShareCard, type CardContent } from "./draw-share-card";

type Card = { file: File; url: string; canShare: boolean };

/**
 * "Share as a picture" (roadmap 1.8): draws the key verse as a tall picture for WhatsApp
 * status or Instagram stories, shows it, then hands it to the share sheet, or saves it where
 * the phone can't share pictures. Everything is drawn on the phone: nothing is uploaded.
 */
export function ShareCardButton({ content, round = false }: { content: CardContent; round?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Free the picture when the reader leaves the page or makes a new one.
  useEffect(() => () => {
    if (card) URL.revokeObjectURL(card.url);
  }, [card]);

  async function open() {
    dialog.current?.showModal();
    if (card) return;
    setBusy(true);
    setProblem(null);
    try {
      const blob = await drawShareCard(content);
      const file = new File([blob], cardFileName(content.reference), { type: "image/png" });
      const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
      setCard({ file, url: URL.createObjectURL(blob), canShare });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The picture couldn't be made.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!card) return;
    try {
      await navigator.share({ files: [card.file], title: content.reference, text: `${content.text} (${content.reference})` });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      download();
    }
  }

  function download() {
    if (!card) return;
    const a = document.createElement("a");
    a.href = card.url;
    a.download = card.file.name;
    a.click();
  }

  const trigger = round ? (
    <button
      type="button"
      onClick={open}
      aria-label="Share as a picture"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-(--soft-2) text-foreground transition-colors hover:bg-(--soft-3)"
    >
      <ImageIcon className="h-5 w-5" aria-hidden />
    </button>
  ) : (
    <button
      type="button"
      onClick={open}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-(--soft-2) px-5 text-sm font-semibold text-foreground transition-colors hover:bg-(--soft-3)"
    >
      <ImageIcon className="h-4 w-4" aria-hidden />
      Share as a picture
    </button>
  );

  return (
    <>
      {trigger}
      <dialog
        ref={dialog}
        aria-label="Share as a picture"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[min(92vw,420px)] rounded-3xl bg-card p-0 text-foreground shadow-xl backdrop:bg-black/60"
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">Share as a picture</p>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-(--soft-2) hover:bg-(--soft-3)"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="flex aspect-[9/16] max-h-[60vh] items-center justify-center self-center overflow-hidden rounded-2xl bg-navy">
            {card ? (
              // A picture made on this phone: next/image has nothing to optimise.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.url} alt={`“${content.text}” ${content.reference}`} className="h-full w-full object-contain" />
            ) : busy ? (
              <Loader2 className="h-6 w-6 animate-spin text-white/70" aria-label="Making the picture" />
            ) : (
              <p className="px-6 text-center text-sm text-white/80">{problem}</p>
            )}
          </div>

          <p className="text-xs text-muted">Made for WhatsApp status and stories. It is drawn on your phone and is not uploaded.</p>

          <div className="flex gap-2">
            {card?.canShare && (
              <button
                type="button"
                onClick={share}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white"
              >
                <Share2 className="h-4 w-4" aria-hidden /> Share
              </button>
            )}
            <button
              type="button"
              onClick={download}
              disabled={!card}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${
                card?.canShare ? "bg-(--soft-2) text-foreground hover:bg-(--soft-3)" : "bg-navy text-white"
              }`}
            >
              <Download className="h-4 w-4" aria-hidden /> Save picture
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
