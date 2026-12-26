import { isTranslation, type Translation, type Verse } from "@/lib/bible/passage";

/** Where the reader's choice of KJV or WEB is kept on the phone. */
export const TRANSLATION_KEY = "bible-translation";

export function savedTranslation(value: string | null | undefined): Translation {
  return isTranslation(value) ? value : "kjv";
}

/** Verses split where the chapter changes, so "Gen 1:1-2:3" can show "Chapter 2" part way. */
export function chapterGroups(verses: Verse[]): { chapter: number; verses: Verse[] }[] {
  const groups: { chapter: number; verses: Verse[] }[] = [];
  for (const v of verses) {
    const last = groups.at(-1);
    if (last && last.chapter === v.chapter) last.verses.push(v);
    else groups.push({ chapter: v.chapter, verses: [v] });
  }
  return groups;
}

/** The passage as plain text for copying: "16 For God so loved… 17 For God sent…". */
export function passageText(title: string, verses: Verse[], translationShort: string): string {
  const body = verses.map((v) => `${v.verse} ${v.text}`).join(" ");
  return `${title} (${translationShort})\n${body}`;
}
