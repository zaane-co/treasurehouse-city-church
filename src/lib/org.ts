import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { toCurrency, type Currency } from "@/lib/currency";

/**
 * The church's preferred currency: the default on the giving form and the first total shown.
 * Read with select("*") so pages keep working, on naira, until the
 * 20261226000001_preferred_currency migration adds organizations.currency.
 */
export const preferredCurrency = cache(async (organizationId: string): Promise<Currency> => {
  const db = await createClient();
  const { data } = await db.from("organizations").select("*").eq("id", organizationId).maybeSingle();
  return toCurrency((data as { currency?: unknown } | null)?.currency);
});
