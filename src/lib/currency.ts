/**
 * The church takes gifts in naira and dollars. Each gift keeps the currency it was given in;
 * amounts in different currencies are never added together or converted.
 */
export const currencies = ["NGN", "USD"] as const;
export type Currency = (typeof currencies)[number];

export const defaultCurrency: Currency = "NGN";

export const currencyLabels: Record<Currency, string> = {
  NGN: "Naira (₦)",
  USD: "US dollars ($)",
};

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (currencies as readonly string[]).includes(value.trim().toUpperCase());
}

/** Reads a currency code from the database or a form; anything unknown becomes the fallback. */
export function toCurrency(value: unknown, fallback: Currency = defaultCurrency): Currency {
  return isCurrency(value) ? (String(value).trim().toUpperCase() as Currency) : fallback;
}

const formatters: Record<Currency, Intl.NumberFormat> = {
  NGN: new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }),
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }),
};

export function formatMoney(value: number | string | null | undefined, currency: unknown = defaultCurrency) {
  return formatters[toCurrency(currency)].format(Number(value ?? 0));
}

export type Total = { currency: Currency; amount: number };

/**
 * Adds amounts up separately for each currency. The preferred currency comes first and is
 * always present (as zero if nothing was given in it); others appear only when used.
 */
export function totalsByCurrency(
  rows: { amount: number | string; currency?: string | null }[],
  preferred: Currency = defaultCurrency
): Total[] {
  const sums = new Map<Currency, number>([[preferred, 0]]);
  for (const row of rows) {
    const c = toCurrency(row.currency, preferred);
    sums.set(c, (sums.get(c) ?? 0) + Number(row.amount));
  }
  return [...sums].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }));
}

/** "₦120,000.00" or "₦120,000.00 + $50.00". */
export function formatTotals(totals: Total[]) {
  return totals.map((t) => formatMoney(t.amount, t.currency)).join(" + ");
}
