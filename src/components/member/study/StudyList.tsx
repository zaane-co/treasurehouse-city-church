"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Highlighter, Loader2, NotebookPen, StickyNote, Trash2 } from "lucide-react";
import type { StudyItem, StudyKind } from "@/lib/study";
import { dayLabel, devotionalHref } from "@/lib/devotional-view";
import { useStudy } from "./StudyProvider";
import { highlightStyle, NoteEditor } from "./StudyTools";

const filters: { value: StudyKind | "all"; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "highlight", label: "Highlights" },
  { value: "note", label: "Notes" },
  { value: "bookmark", label: "Bookmarks" },
];

/** Every highlight, bookmark and note, newest day first (roadmap 1.7). */
export function StudyList({ titles }: { titles: Record<string, string> }) {
  const study = useStudy();
  const [filter, setFilter] = useState<StudyKind | "all">("all");
  if (!study) return null;

  if (!study.ready) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Opening your notes…
      </p>
    );
  }

  const shown = study.items.filter((i) => filter === "all" || i.kind === filter || (filter === "note" && i.kind === "highlight" && i.note?.trim()));
  const byDate = new Map<string, StudyItem[]>();
  for (const item of [...shown].sort((a, b) => b.devotional_date.localeCompare(a.devotional_date) || a.edited_at.localeCompare(b.edited_at))) {
    byDate.set(item.devotional_date, [...(byDate.get(item.devotional_date) ?? []), item]);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${
              filter === f.value ? "bg-navy text-white" : "bg-(--soft-2) text-foreground hover:bg-(--soft-3)"
            }`}
          >
            {f.label}
          </button>
        ))}
        {study.waiting > 0 && <span className="ml-auto text-xs text-muted">{study.waiting} waiting to sync</span>}
      </div>

      {byDate.size === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-(--soft-2) p-6 lg:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-accent">
            <NotebookPen className="h-6 w-6" aria-hidden />
          </span>
          <p className="text-lg font-semibold text-foreground">{filter === "all" ? "Nothing saved yet" : "None of these yet"}</p>
          <p className="max-w-md text-sm text-muted">
            In any devotional, select words to highlight them, tap the bookmark to keep the day, or write a note under the reading. They all come
            together here.
          </p>
          <Link href="/app/devotional" className="mt-1 rounded-xl bg-navy px-5 py-3 text-sm font-semibold text-white">
            Go to devotionals
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[...byDate].map(([date, items]) => (
            <section key={date} className="flex flex-col gap-3 rounded-3xl border border-(--soft-line) bg-card p-5">
              <Link href={devotionalHref(date)} className="group">
                <span className="block text-xs text-muted">{dayLabel(date, { year: true })}</span>
                <span className="block font-semibold text-foreground group-hover:underline">{titles[date] ?? "Devotional"}</span>
              </Link>
              <ul className="flex flex-col gap-2.5">
                {items.map((item) => (
                  <Entry key={item.id} item={item} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <NoteEditor />
    </div>
  );
}

function Entry({ item }: { item: StudyItem }) {
  const study = useStudy()!;
  const remove = (
    <button
      type="button"
      onClick={() => void study.remove(item.id)}
      aria-label="Delete"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-(--soft-2) hover:text-danger"
    >
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  );

  if (item.kind === "bookmark") {
    return (
      <li className="flex items-center gap-2 rounded-2xl bg-(--soft-1) px-3.5 py-2">
        <Bookmark className="h-4 w-4 text-accent-ink" aria-hidden />
        <span className="flex-1 text-sm text-foreground">Bookmarked</span>
        {remove}
      </li>
    );
  }

  const Icon = item.kind === "note" ? StickyNote : Highlighter;
  return (
    <li
      className="flex items-start gap-2 rounded-2xl bg-(--soft-1) p-3.5"
      style={item.kind === "highlight" ? { borderLeft: `4px solid ${highlightStyle[item.color ?? "yellow"].replace(/0\.\d+\)$/, "0.95)")}` } : undefined}
    >
      <Icon className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden />
      <button type="button" onClick={() => study.editNote(item)} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        {item.quote && <span className="font-verse line-clamp-4 text-[0.98rem] text-foreground">“{item.quote}”</span>}
        {item.note?.trim() ? (
          <span className="line-clamp-6 whitespace-pre-line text-sm text-foreground/85">{item.note}</span>
        ) : (
          <span className="text-sm text-muted">Add a note</span>
        )}
      </button>
      {remove}
    </li>
  );
}
