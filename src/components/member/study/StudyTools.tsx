"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, Highlighter, NotebookPen, StickyNote, Trash2, X } from "lucide-react";
import { highlightColors, type HighlightColor, type StudyItem } from "@/lib/study";
import { anchorString, marksFor, segments } from "@/lib/study-store";
import { useStudy } from "./StudyProvider";

/** Highlight colours that read on both the light and the dark theme. */
export const highlightStyle: Record<HighlightColor, string> = {
  yellow: "rgba(250, 204, 21, 0.38)",
  green: "rgba(74, 222, 128, 0.34)",
  blue: "rgba(96, 165, 250, 0.36)",
  pink: "rgba(244, 114, 182, 0.34)",
  purple: "rgba(167, 139, 250, 0.38)",
};

const colorNames: Record<HighlightColor, string> = { yellow: "Yellow", green: "Green", blue: "Blue", pink: "Pink", purple: "Purple" };

/**
 * A block of the devotional the member can highlight. Its text content must be exactly `text`,
 * so a selection's place in it can be counted.
 */
export function StudyText({ block, text }: { block: string; text: string }) {
  const study = useStudy();
  if (!study) return <>{text}</>;
  const marks = marksFor(block, text, study.items);
  return (
    <span data-study-block={block}>
      {segments(text, marks).map((s) =>
        s.mark ? (
          <mark
            key={s.start}
            data-mark={s.mark.id}
            onClick={() => study.setPicked({ type: "mark", id: s.mark!.id })}
            style={{ backgroundColor: highlightStyle[s.mark.color] }}
            className={`cursor-pointer rounded-[3px] text-inherit ${s.mark.hasNote ? "underline decoration-dotted decoration-2 underline-offset-4" : ""} ${
              study.picked?.type === "mark" && study.picked.id === s.mark.id ? "outline outline-2 outline-offset-1 outline-accent-ink" : ""
            }`}
          >
            {s.text}
          </mark>
        ) : (
          <span key={s.start}>{s.text}</span>
        ),
      )}
    </span>
  );
}

/** Where a selection starts and ends inside its block, counted in characters. */
function readSelection(): { block: string; start: number; end: number; quote: string } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const el = (n: Node) => (n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement);
  const block = el(range.startContainer)?.closest<HTMLElement>("[data-study-block]");
  if (!block || block !== el(range.endContainer)?.closest("[data-study-block]")) return null;
  const count = (node: Node, offset: number) => {
    const r = document.createRange();
    r.selectNodeContents(block);
    r.setEnd(node, offset);
    return r.toString().length;
  };
  let start = count(range.startContainer, range.startOffset);
  let end = count(range.endContainer, range.endOffset);
  const text = block.textContent ?? "";
  // Leave out spaces caught at either end.
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (end - start < 2) return null;
  return { block: block.dataset.studyBlock!, start, end, quote: text.slice(start, end).slice(0, 2000) };
}

/**
 * The bar that appears when the member selects words in the devotional or taps a highlight:
 * colours, a note, and (for a highlight) remove. It sits above the tab bar on a phone.
 */
export function StudyBar() {
  const study = useStudy();
  const setPicked = study?.setPicked;

  useEffect(() => {
    if (!setPicked) return;
    const onChange = () => {
      const s = readSelection();
      if (s) setPicked({ type: "selection", ...s });
      else setPicked((prev) => (prev?.type === "selection" ? null : prev));
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [setPicked]);

  if (!study?.date || !study.picked) return null;
  const { picked, items, date } = study;
  const existing = picked.type === "mark" ? items.find((i) => i.id === picked.id) : undefined;
  if (picked.type === "mark" && !existing) return null;

  async function colour(color: HighlightColor) {
    if (!study || !date || !picked) return;
    if (existing) await study.save({ ...existing, color });
    else if (picked.type === "selection")
      await study.save({ devotional_date: date, kind: "highlight", anchor: anchorString(picked), quote: picked.quote, color });
    window.getSelection()?.removeAllRanges();
    study.setPicked(null);
  }

  async function note() {
    if (!study || !date || !picked) return;
    let item = existing;
    if (!item && picked.type === "selection") {
      item = await study.save({ devotional_date: date, kind: "highlight", anchor: anchorString(picked), quote: picked.quote, color: "yellow" });
    }
    window.getSelection()?.removeAllRanges();
    study.setPicked(null);
    if (item) study.editNote(item);
  }

  async function remove() {
    if (!study || !existing) return;
    await study.remove(existing.id);
    study.setPicked(null);
  }

  // Keep the selection when a button is pressed (a tap would otherwise clear it first).
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();

  return (
    <div
      role="toolbar"
      aria-label="Highlight"
      className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-8"
    >
      <div className="flex items-center gap-1.5 rounded-full bg-navy p-1.5 pl-3 text-white shadow-xl" onPointerDown={keep} onMouseDown={keep}>
        <Highlighter className="mr-1 h-4 w-4 text-accent" aria-hidden />
        {highlightColors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => void colour(c)}
            aria-label={`Highlight ${colorNames[c].toLowerCase()}`}
            aria-pressed={existing?.color === c}
            className={`h-8 w-8 rounded-full border-2 ${existing?.color === c ? "border-white" : "border-transparent"}`}
            style={{ backgroundColor: highlightStyle[c].replace(/0\.\d+\)$/, "0.95)") }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-white/20" aria-hidden />
        <button type="button" onClick={() => void note()} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-white/10">
          <StickyNote className="h-4 w-4" aria-hidden /> Note
        </button>
        {existing && (
          <button type="button" onClick={() => void remove()} aria-label="Remove highlight" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            window.getSelection()?.removeAllRanges();
            study.setPicked(null);
          }}
          aria-label="Close"
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

type Draft = NonNullable<NonNullable<ReturnType<typeof useStudy>>["noteDraft"]>;

/** The sheet for writing a note, on a highlight or on the whole day. */
export function NoteEditor() {
  const study = useStudy();
  const dialog = useRef<HTMLDialogElement>(null);
  const draft = study?.noteDraft;

  useEffect(() => {
    if (draft) dialog.current?.showModal();
  }, [draft]);

  if (!study) return null;

  return (
    <dialog
      ref={dialog}
      onClose={study.closeNote}
      aria-label="Note"
      className="mb-0 mt-auto w-full max-w-none rounded-t-3xl bg-card p-0 text-foreground shadow-xl backdrop:bg-black/50 sm:m-auto sm:w-[min(92vw,520px)] sm:rounded-3xl"
    >
      {draft && <NoteForm key={draft.id ?? "new"} draft={draft} close={() => dialog.current?.close()} />}
    </dialog>
  );
}

function NoteForm({ draft, close }: { draft: Draft; close: () => void }) {
  const study = useStudy();
  const [text, setText] = useState(draft.note ?? "");

  async function save() {
    if (!study) return;
    const note = text.trim().slice(0, 10000);
    if (draft.kind === "note" && !note) {
      if (draft.id) await study.remove(draft.id);
    } else {
      await study.save({ ...draft, note: note || null } as StudyItem);
    }
    close();
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-3 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center justify-between">
        <p className="font-semibold">{draft.kind === "note" ? "Note for the day" : "Note on your highlight"}</p>
        <button type="button" onClick={close} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-(--soft-2)">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {draft.quote && (
        <blockquote
          className="font-verse rounded-2xl px-4 py-3 text-[0.98rem] leading-relaxed"
          style={{ backgroundColor: highlightStyle[draft.color ?? "yellow"] }}
        >
          {draft.quote}
        </blockquote>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        maxLength={10000}
        autoFocus
        placeholder="What is God saying to you here?"
        className="w-full resize-y rounded-2xl border border-(--soft-line) bg-(--soft-1) p-4 text-base leading-7 outline-none focus:border-accent-ink"
      />
      <p className="text-xs text-muted">Only you can see your notes.</p>
      <button type="submit" className="min-h-11 rounded-xl bg-navy px-5 text-sm font-semibold text-white">
        Save note
      </button>
    </form>
  );
}

/** Bookmark the day, so it's easy to find again in My study. */
export function BookmarkButton({ round = false }: { round?: boolean }) {
  const study = useStudy();
  if (!study?.date || !study.ready) return null;
  const mark = study.items.find((i) => i.kind === "bookmark");
  const toggle = () =>
    mark ? study.remove(mark.id) : study.save({ devotional_date: study.date!, kind: "bookmark", anchor: "day" });
  const Icon = mark ? BookmarkCheck : Bookmark;

  if (round) {
    return (
      <button
        type="button"
        onClick={() => void toggle()}
        aria-pressed={Boolean(mark)}
        aria-label={mark ? "Remove bookmark" : "Bookmark this day"}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${
          mark ? "bg-accent text-accent-foreground" : "bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
        }`}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={Boolean(mark)}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
        mark ? "bg-accent text-accent-foreground" : "bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {mark ? "Bookmarked" : "Bookmark this day"}
    </button>
  );
}

/** "My notes" under the reading: the day's own note and every highlight with a note. */
export function DayNotes() {
  const study = useStudy();
  if (!study?.date || !study.ready) return null;
  const dayNote = study.items.find((i) => i.kind === "note" && i.anchor === "day");
  const highlights = study.items.filter((i) => i.kind === "highlight");
  const date = study.date;

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-(--soft-line) p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          <NotebookPen className="h-4 w-4" aria-hidden /> My notes
        </span>
        <Link href="/app/me/study" className="text-sm font-medium text-accent-ink hover:underline">
          All my notes
        </Link>
      </div>

      {dayNote ? (
        <button
          type="button"
          onClick={() => study.editNote(dayNote)}
          className="whitespace-pre-line rounded-2xl bg-(--soft-1) p-4 text-left leading-7 text-foreground hover:bg-(--soft-2)"
        >
          {dayNote.note}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => study.editNote({ devotional_date: date, kind: "note", anchor: "day" })}
          className="flex min-h-12 items-center gap-2 rounded-2xl border border-dashed border-(--soft-line) px-4 text-left text-sm text-muted hover:bg-(--soft-1)"
        >
          <StickyNote className="h-4 w-4" aria-hidden /> Write a note on today&apos;s word
        </button>
      )}

      {highlights.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {highlights.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => study.editNote(h)}
                className="flex w-full flex-col gap-1 rounded-2xl bg-(--soft-1) p-3.5 text-left hover:bg-(--soft-2)"
                style={{ borderLeft: `4px solid ${highlightStyle[h.color ?? "yellow"].replace(/0\.\d+\)$/, "0.95)")}` }}
              >
                <span className="font-verse line-clamp-3 text-[0.98rem] text-foreground">“{h.quote}”</span>
                <span className="text-sm text-muted">{h.note?.trim() ? h.note : "Add a note"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted">Select any words above to highlight them. Your notes are private and come with you to any phone you sign in on.</p>
    </section>
  );
}
