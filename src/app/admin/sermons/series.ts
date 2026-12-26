import { createClient } from "@/lib/supabase/server";

/** Series names already used, drafts included, so the form can suggest them and spellings stay the same. */
export async function seriesInUse(organizationId: string): Promise<string[]> {
  const db = await createClient();
  const { data } = await db.from("sermons").select("series").eq("organization_id", organizationId).not("series", "is", null).limit(2000);
  return [...new Set((data ?? []).map((r) => r.series as string))].sort((a, b) => a.localeCompare(b));
}
