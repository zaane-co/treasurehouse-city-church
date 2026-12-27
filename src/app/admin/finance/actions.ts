"use server";

import { revalidatePath } from "next/cache";
import { actionContext, audit, backTo, num, text } from "@/lib/actions";
import { can } from "@/lib/permissions";
import { isCurrency, toCurrency } from "@/lib/currency";

const HREF = "/admin/finance";
const GIVING_TYPES = ["tithe", "offering", "donation", "pledge", "other"];

function receiptNumber() {
  const d = new Date();
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `RCP-${day}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export async function recordGiving(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.recordGiving);
  const type = text(form, "giving_type");
  const amount = num(form, "amount");
  if (!type || !GIVING_TYPES.includes(type) || amount === null || amount <= 0) {
    backTo(HREF, { error: "Choose a type and enter an amount above zero." });
  }
  if (!isCurrency(text(form, "currency"))) backTo(HREF, { error: "Choose naira or US dollars." });
  const currency = toCurrency(text(form, "currency"));

  const receipt = receiptNumber();
  const received = text(form, "received_at");
  const { data, error } = await db
    .from("giving_records")
    .insert({
      organization_id: profile.organizationId,
      branch_id: profile.branchId,
      member_id: text(form, "member_id"),
      fund_id: text(form, "fund_id"),
      amount,
      currency,
      giving_type: type,
      payment_method: text(form, "payment_method") ?? "cash",
      received_at: received ? new Date(received).toISOString() : new Date().toISOString(),
      reference: text(form, "reference"),
      note: text(form, "note"),
      receipt_number: receipt,
      created_by_profile_id: profile.id,
    })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not record this gift." });

  await audit(db, profile, "giving.record", "giving_record", data.id, { amount, currency, type, receipt });
  revalidatePath(HREF);
  backTo(HREF, { notice: `Recorded, receipt ${receipt}` });
}

export async function createFund(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.recordGiving);
  const name = text(form, "name");
  if (!name) backTo(HREF, { error: "Give the fund a name." });

  const { data, error } = await db
    .from("funds")
    .insert({
      organization_id: profile.organizationId,
      branch_id: profile.branchId,
      name,
      code: text(form, "code"),
    })
    .select("id")
    .single();
  if (error || !data) backTo(HREF, { error: "Could not create the fund." });

  await audit(db, profile, "fund.create", "fund", data.id);
  revalidatePath(HREF);
  backTo(HREF, { notice: "Fund created" });
}

/** Renames a fund or changes its code. Gifts already given to it stay with it. */
export async function updateFund(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.recordGiving);
  const id = text(form, "id");
  const name = text(form, "name");
  if (!id || !name) backTo(HREF, { error: "Give the fund a name." });
  if (name.length > 120) backTo(HREF, { error: "Keep the fund name under 120 characters." });

  const { data, error } = await db
    .from("funds")
    .update({ name, code: text(form, "code") })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(HREF, { error: "Could not save the fund. Reload the page and try again." });

  await audit(db, profile, "fund.update", "fund", id, { name });
  revalidatePath(HREF);
  backTo(HREF, { notice: "Fund saved" });
}

/** Retires a fund (it is no longer offered for new gifts) or brings it back. */
export async function setFundActive(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.recordGiving);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing fund." });
  const active = text(form, "active") === "true";

  const { data, error } = await db
    .from("funds")
    .update({ is_active: active })
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) backTo(HREF, { error: "Could not change the fund. Reload the page and try again." });

  await audit(db, profile, active ? "fund.reopen" : "fund.retire", "fund", id);
  revalidatePath(HREF);
  backTo(HREF, { notice: active ? "Fund back in use" : "Fund retired. Its past gifts are kept" });
}

/** Deletes a fund no gift was ever recorded against. One with gifts is retired instead. */
export async function deleteFund(form: FormData) {
  const { profile, db } = await actionContext(HREF, can.recordGiving);
  const id = text(form, "id");
  if (!id) backTo(HREF, { error: "Missing fund." });

  const { count, error: countError } = await db
    .from("giving_records")
    .select("id", { count: "exact", head: true })
    .eq("fund_id", id);
  if (countError) backTo(HREF, { error: "Could not delete the fund. Reload the page and try again." });
  if ((count ?? 0) > 0) backTo(HREF, { error: "Gifts were recorded to this fund, so retire it instead. That keeps the records." });

  const { data, error } = await db
    .from("funds")
    .delete()
    .eq("id", id)
    .eq("organization_id", profile.organizationId)
    .select("id, name")
    .maybeSingle();
  if (error || !data) backTo(HREF, { error: "Could not delete the fund. Reload the page and try again." });

  await audit(db, profile, "fund.delete", "fund", id, { name: data.name });
  revalidatePath(HREF);
  backTo(HREF, { notice: "Fund deleted" });
}
