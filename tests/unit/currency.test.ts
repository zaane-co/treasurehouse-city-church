import { describe, expect, it } from "vitest";
import { formatMoney, formatTotals, isCurrency, toCurrency, totalsByCurrency } from "@/lib/currency";

describe("currency codes", () => {
  it("accepts naira and dollars, in any case or with spaces", () => {
    expect(isCurrency("NGN")).toBe(true);
    expect(isCurrency("usd")).toBe(true);
    expect(isCurrency("USD ")).toBe(true);
    expect(toCurrency("usd")).toBe("USD");
  });

  it("rejects anything else and falls back", () => {
    expect(isCurrency("EUR")).toBe(false);
    expect(isCurrency(null)).toBe(false);
    expect(isCurrency(12)).toBe(false);
    expect(toCurrency("EUR")).toBe("NGN");
    expect(toCurrency(undefined, "USD")).toBe("USD");
  });
});

describe("formatting", () => {
  it("shows naira with the naira sign and dollars with the dollar sign", () => {
    expect(formatMoney(1500, "NGN")).toBe("₦1,500.00");
    expect(formatMoney("25.5", "USD")).toBe("$25.50");
  });

  it("treats a missing currency as naira", () => {
    expect(formatMoney(10)).toBe("₦10.00");
    expect(formatMoney(null, null)).toBe("₦0.00");
  });
});

describe("totals", () => {
  const gifts = [
    { amount: "1000.10", currency: "NGN" },
    { amount: 50, currency: "USD" },
    { amount: 2000.2, currency: "NGN" },
    { amount: "25.25", currency: "usd" },
  ];

  it("adds each currency separately and never mixes them", () => {
    expect(totalsByCurrency(gifts)).toEqual([
      { currency: "NGN", amount: 3000.3 },
      { currency: "USD", amount: 75.25 },
    ]);
  });

  it("puts the preferred currency first", () => {
    expect(totalsByCurrency(gifts, "USD").map((t) => t.currency)).toEqual(["USD", "NGN"]);
  });

  it("always shows the preferred currency, even at zero", () => {
    expect(totalsByCurrency([], "USD")).toEqual([{ currency: "USD", amount: 0 }]);
    expect(formatTotals(totalsByCurrency([]))).toBe("₦0.00");
  });

  it("leaves out a currency nobody gave in", () => {
    expect(formatTotals(totalsByCurrency([{ amount: 5, currency: "NGN" }]))).toBe("₦5.00");
  });

  it("counts a gift with no currency in the preferred one", () => {
    expect(totalsByCurrency([{ amount: 5, currency: null }], "USD")).toEqual([{ currency: "USD", amount: 5 }]);
  });

  it("joins both totals for display", () => {
    expect(formatTotals(totalsByCurrency(gifts))).toBe("₦3,000.30 + $75.25");
  });
});
