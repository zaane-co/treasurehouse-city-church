"use server";

import { createClient } from "@/lib/supabase/server";
import { fetchPassage, isTranslation, type Passage } from "@/lib/bible/passage";
import { panelRefs } from "@/lib/passage-view";

export type PassageResult = { passages: Passage[] } | { error: string };

/**
 * The verses for a reference as written in a devotional ("Rom 8:28; 12:1-2"), for the passage
 * panel (roadmap 1.5). The text is public, so this needs no sign-in check of its own.
 */
export async function readPassages(translation: string, reference: string): Promise<PassageResult> {
  if (!isTranslation(translation)) return { error: "That translation isn't available." };
  const refs = panelRefs(String(reference));
  if (refs.length === 0) return { error: "We couldn't read that reference." };
  try {
    const supabase = await createClient();
    const passages = await Promise.all(refs.map((ref) => fetchPassage(supabase, translation, ref)));
    return { passages };
  } catch (e) {
    console.error("[bible] passage failed", reference, e);
    return { error: "The passage couldn't be loaded. Check your connection and try again." };
  }
}
