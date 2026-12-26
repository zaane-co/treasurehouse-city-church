import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { noStreak, parseStreak, type Streak } from "@/lib/streak";

/** The signed-in person's reading streak. A failed read shows no streak rather than an error. */
export const readingStreak = cache(async (): Promise<Streak> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("my_reading_streak");
    return parseStreak(data);
  } catch {
    return noStreak;
  }
});
