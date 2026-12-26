// Server code only: it reads the member directory with whichever client it is given.
import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneKey } from "@/lib/intake";

type Db = SupabaseClient;

export type MemberMatch = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  membership_status: string;
  /** What matched: the phone number, the email, or both. */
  on: ("phone" | "email")[];
};

type Entry = { id: string; phone: string | null; email: string | null };

/**
 * Members who already have an entry's phone number or email. Phones are stored however people
 * typed them, so candidates are found by their last four digits and then compared on the last ten.
 */
export async function findMatches(db: Db, organizationId: string, entries: Entry[]) {
  const result = new Map<string, MemberMatch[]>();
  await Promise.all(
    entries.map(async (entry) => {
      const key = phoneKey(entry.phone);
      const email = entry.email?.trim().toLowerCase() || null;
      const filters: string[] = [];
      if (key.length >= 7) filters.push(`phone.ilike.%${key.slice(-4)}%`);
      if (email && !/[,()]/.test(email)) filters.push(`email.ilike.${email}`);
      if (filters.length === 0) {
        result.set(entry.id, []);
        return;
      }
      const { data } = await db
        .from("members")
        .select("id, first_name, last_name, phone, email, membership_status")
        .eq("organization_id", organizationId)
        .or(filters.join(","))
        .limit(20);
      const matches: MemberMatch[] = [];
      for (const m of data ?? []) {
        const on: MemberMatch["on"] = [];
        if (key.length >= 7 && phoneKey(m.phone) === key) on.push("phone");
        if (email && m.email?.trim().toLowerCase() === email) on.push("email");
        if (on.length > 0) matches.push({ ...m, on });
      }
      result.set(entry.id, matches);
    })
  );
  return result;
}
