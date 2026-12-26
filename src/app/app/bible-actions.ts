"use server";

import { createClient } from "@/lib/supabase/server";
import { fetchPassage, isTranslation, type Passage } from "@/lib/bible/passage";
import { parseRefs } from "@/lib/bible/ref";

export type PassageResult = { passages: Passage[] } | { error: string };

/** At most this many parts of one reference ("Rom 8:28; 12:1-2" is two). */
const MAX_PARTS = 6;

/**
 * The verses for a reference as written in a devotional ("Rom 8:28; 12:1-2"), for the passage
 * panel (roadmap 1.5). The text is public, so this needs no sign-in check of its own.
 */
export async function readPassages(translation: string, reference: string): Promise<PassageResult> {
  if (!isTranslation(translation)) return { error: "That translation isn't available." };
  const refs = parseRefs(String(reference).slice(0, 300)).slice(0, MAX_PARTS);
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
