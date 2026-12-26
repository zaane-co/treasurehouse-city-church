import { beforeEach, describe, expect, it, vi } from "vitest";
import { Redirect, form, redirectOf } from "./helpers";

const state = vi.hoisted(() => ({ inserted: [] as Record<string, unknown>[], updated: [] as Record<string, unknown>[], updateError: null as null | { message: string } }));

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/actions", async () => {
  const db = {
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        state.inserted.push(row);
        return { select: () => ({ single: async () => ({ data: { id: "gift-1" }, error: null }) }) };
      },
      update: (row: Record<string, unknown>) => {
        state.updated.push(row);
        return { eq: async () => ({ error: state.updateError }) };
      },
    }),
  };
  const real = await vi.importActual<typeof import("@/lib/actions")>("@/lib/actions");
  return {
    text: real.text,
    num: real.num,
    actionContext: async () => ({ profile: { id: "p1", organizationId: "org1", branchId: "b1", role: "super_admin" }, db }),
    audit: async () => {},
    backTo: (path: string, flash: { error?: string; notice?: string }) => {
      throw new Redirect(`${path}?${new URLSearchParams(flash as Record<string, string>)}`);
    },
  };
});

const giving = await import("@/app/admin/finance/actions");
const settings = await import("@/app/admin/settings/actions");

beforeEach(() => {
  state.inserted = [];
  state.updated = [];
  state.updateError = null;
});

const gift = (extra: Record<string, string>) => form({ giving_type: "offering", amount: "100", payment_method: "cash", ...extra });

describe("recording a gift", () => {
  it("saves a naira gift as NGN", async () => {
    await redirectOf(() => giving.recordGiving(gift({ currency: "NGN" })));
    expect(state.inserted[0]).toMatchObject({ amount: 100, currency: "NGN" });
  });

  it("saves a dollar gift as USD", async () => {
    await redirectOf(() => giving.recordGiving(gift({ currency: "USD" })));
    expect(state.inserted[0]).toMatchObject({ amount: 100, currency: "USD" });
  });

  it("refuses a currency other than naira or dollars", async () => {
    const to = await redirectOf(() => giving.recordGiving(gift({ currency: "EUR" })));
    expect(to).toContain("error=");
    expect(state.inserted).toHaveLength(0);
  });

  it("refuses a gift with no currency", async () => {
    await redirectOf(() => giving.recordGiving(gift({})));
    expect(state.inserted).toHaveLength(0);
  });
});

describe("preferred currency setting", () => {
  it("saves the choice on the organisation", async () => {
    const to = await redirectOf(() => settings.setPreferredCurrency(form({ currency: "USD" })));
    expect(state.updated[0]).toEqual({ currency: "USD" });
    expect(to).toContain("notice=");
  });

  it("refuses anything but naira or dollars", async () => {
    await redirectOf(() => settings.setPreferredCurrency(form({ currency: "GBP" })));
    expect(state.updated).toHaveLength(0);
  });

  it("explains when the migration hasn't been run", async () => {
    state.updateError = { message: 'column "currency" does not exist' };
    const to = await redirectOf(() => settings.setPreferredCurrency(form({ currency: "USD" })));
    expect(decodeURIComponent(to.replace(/\+/g, " "))).toContain("run the preferred_currency migration first");
  });
});
