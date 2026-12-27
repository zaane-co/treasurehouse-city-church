import type { Metadata } from "next";
import { Banknote, FolderPlus, Gift, HandCoins, Landmark, ReceiptText, Wallet } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/permissions";
import { firstParam, formatShortDate } from "@/lib/format";
import { currencies, currencyLabels, formatMoney, formatTotals, totalsByCurrency } from "@/lib/currency";
import { preferredCurrency } from "@/lib/org";
import { createFund, deleteFund, recordGiving, setFundActive, updateFund } from "./actions";
import { Badge, Card, ConfirmButton, EmptyState, Field, Flash, PageHeader, SelectField, StatCard, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Giving" };

const typeLabels: Record<string, string> = {
  tithe: "Tithe",
  offering: "Offering",
  donation: "Donation",
  pledge: "Pledge",
  other: "Other",
};

const methodLabels: Record<string, string> = {
  cash: "Cash",
  transfer: "Bank transfer",
  online: "Online",
  pos: "POS",
};

export default async function GivingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/finance");
  const params = await searchParams;
  const db = await createClient();
  const org = profile.organizationId;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const canRecord = can.recordGiving.includes(profile.role);
  const preferred = await preferredCurrency(org);

  const [{ data: monthRows }, { data: rows }, { data: funds }, { data: members }] = await Promise.all([
    db
      .from("giving_records")
      .select("amount, currency, giving_type")
      .eq("organization_id", org)
      .gte("received_at", monthStart.toISOString()),
    db
      .from("giving_records")
      .select("id, amount, currency, giving_type, payment_method, received_at, receipt_number, reference, members(first_name, last_name), funds(name)")
      .eq("organization_id", org)
      .order("received_at", { ascending: false })
      .limit(100),
    db.from("funds").select("id, name, code, is_active, giving_records(count)").eq("organization_id", org).order("name"),
    canRecord
      ? db
          .from("members")
          .select("id, first_name, last_name")
          .eq("organization_id", org)
          .in("membership_status", ["active", "visitor"])
          .order("last_name")
          .limit(300)
      : Promise.resolve({ data: [] }),
  ]);

  // Naira and dollars are totalled separately, never added together.
  const month = monthRows ?? [];
  const sumOf = (type?: string) =>
    formatTotals(totalsByCurrency(type ? month.filter((r) => r.giving_type === type) : month, preferred));
  const countOf = (type?: string) => (type ? month.filter((r) => r.giving_type === type).length : month.length);
  const gifts = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "gift" : "gifts"}`;
  const monthName = monthStart.toLocaleDateString("en-GB", { month: "long" });
  const ledger = rows ?? [];

  return (
    <>
      <PageHeader title="Giving" description="Tithes, offerings and donations with receipts. Gifts are recorded, never edited or deleted." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Given in ${monthName}`} value={sumOf()} icon={Wallet} hint={gifts(countOf())} />
        <StatCard label="Tithes" value={sumOf("tithe")} icon={Landmark} hint={gifts(countOf("tithe"))} />
        <StatCard label="Offerings" value={sumOf("offering")} icon={HandCoins} hint={gifts(countOf("offering"))} />
        <StatCard label="Donations" value={sumOf("donation")} icon={Gift} hint={gifts(countOf("donation"))} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Recent gifts"
          description={ledger.length > 0 ? `The last ${ledger.length} recorded, newest first.` : undefined}
          className="xl:col-span-2"
          flush
        >
          {ledger.length === 0 ? (
            <EmptyState icon={ReceiptText} title="No gifts recorded yet" text="Gifts you record will be listed here with their receipt numbers." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface/60 text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-3 font-semibold">Date</th>
                    <th className="whitespace-nowrap px-5 py-3 font-semibold">From</th>
                    <th className="whitespace-nowrap px-5 py-3 font-semibold">Type</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-semibold">Amount</th>
                    <th className="whitespace-nowrap px-5 py-3 font-semibold">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ledger.map((r) => {
                    const m = Array.isArray(r.members) ? r.members[0] : r.members;
                    const f = Array.isArray(r.funds) ? r.funds[0] : r.funds;
                    return (
                      <tr key={r.id} className="hover:bg-surface/50">
                        <td className="whitespace-nowrap px-5 py-3 text-muted">{formatShortDate(r.received_at)}</td>
                        <td className="px-5 py-3">
                          <span className={m ? "font-medium text-foreground" : "italic text-muted"}>
                            {m ? `${m.first_name} ${m.last_name}` : "Anonymous"}
                          </span>
                          {f?.name && <span className="block text-xs text-muted">{f.name}</span>}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={r.giving_type === "tithe" ? "accent" : "neutral"}>
                            {typeLabels[r.giving_type] ?? r.giving_type}
                          </Badge>
                          <span className="mt-1 block text-xs text-muted">
                            {methodLabels[r.payment_method] ?? r.payment_method}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums text-foreground">
                          {formatMoney(r.amount, r.currency)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3">
                          <span className="font-mono text-xs text-muted">{r.receipt_number}</span>
                          {r.reference && <span className="block max-w-[10rem] truncate text-xs text-muted">Ref {r.reference}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {canRecord && (
          <div className="space-y-6">
            <Card title="Record a gift" description="A receipt number is issued when you save.">
              <form action={recordGiving} className="space-y-4">
                <SelectField
                  label="Type"
                  name="giving_type"
                  required
                  defaultValue="offering"
                  options={[
                    { value: "tithe", label: "Tithe" },
                    { value: "offering", label: "Offering" },
                    { value: "donation", label: "Donation" },
                    { value: "pledge", label: "Pledge payment" },
                    { value: "other", label: "Other" },
                  ]}
                />
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                  <Field label="Amount" name="amount" type="number" step="0.01" required />
                  <SelectField
                    label="Currency"
                    name="currency"
                    required
                    defaultValue={preferred}
                    options={currencies.map((c) => ({ value: c, label: currencyLabels[c] }))}
                  />
                </div>
                <SelectField
                  label="Method"
                  name="payment_method"
                  defaultValue="cash"
                  options={[
                    { value: "cash", label: "Cash" },
                    { value: "transfer", label: "Bank transfer" },
                    { value: "online", label: "Online" },
                    { value: "pos", label: "POS" },
                  ]}
                />
                <SelectField
                  label="Given by"
                  name="member_id"
                  placeholder="Anonymous"
                  hint="optional"
                  options={(members ?? []).map((m) => ({ value: m.id, label: `${m.first_name} ${m.last_name}` }))}
                />
                <SelectField
                  label="Fund"
                  name="fund_id"
                  placeholder="General"
                  hint="optional"
                  options={(funds ?? []).filter((f) => f.is_active).map((f) => ({ value: f.id, label: f.name }))}
                />
                <Field label="Date" name="received_at" type="date" hint="empty means today" />
                <Field label="Payment reference" name="reference" />
                <Field label="Note" name="note" />
                <SubmitButton className="w-full">
                  <Banknote className="h-4 w-4" aria-hidden />
                  Record gift
                </SubmitButton>
              </form>
            </Card>

            <Card title="Funds" description="Set money aside for a purpose, such as a building project.">
              {(funds ?? []).length > 0 && (
                <ul className="mb-4 divide-y divide-border rounded-lg border border-border">
                  {(funds ?? []).map((f) => {
                    const gifts = (f.giving_records as { count: number }[] | null)?.[0]?.count ?? 0;
                    return (
                      <li key={f.id} className="px-3 py-2 text-sm">
                        <details>
                          <summary className="flex cursor-pointer list-none items-center gap-2">
                            <span className={`flex-1 truncate font-medium ${f.is_active ? "text-foreground" : "text-muted line-through"}`}>{f.name}</span>
                            {!f.is_active && <Badge tone="neutral">Retired</Badge>}
                            <span className="text-xs text-muted">Edit</span>
                          </summary>
                          <div className="mt-3 space-y-3 pb-1">
                            <form action={updateFund} className="space-y-3">
                              <input type="hidden" name="id" value={f.id} />
                              <Field label="Name" name="name" required defaultValue={f.name} />
                              <Field label="Code" name="code" hint="optional" defaultValue={f.code ?? undefined} />
                              <SubmitButton variant="secondary" size="sm">Save fund</SubmitButton>
                            </form>
                            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                              <form action={setFundActive}>
                                <input type="hidden" name="id" value={f.id} />
                                <input type="hidden" name="active" value={f.is_active ? "false" : "true"} />
                                <SubmitButton variant="ghost" size="sm">{f.is_active ? "Retire" : "Use again"}</SubmitButton>
                              </form>
                              {gifts === 0 ? (
                                <form action={deleteFund}>
                                  <input type="hidden" name="id" value={f.id} />
                                  <ConfirmButton size="sm" question={`Delete the fund “${f.name}”?`}>Delete</ConfirmButton>
                                </form>
                              ) : (
                                <p className="self-center text-xs text-muted">
                                  {gifts.toLocaleString("en-GB")} gift{gifts === 1 ? "" : "s"} recorded, so it can be retired but not deleted.
                                </p>
                              )}
                            </div>
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              )}
              <form action={createFund} className="space-y-4">
                <Field label="Name" name="name" required placeholder="Building project" />
                <Field label="Code" name="code" hint="optional" />
                <SubmitButton variant="secondary">
                  <FolderPlus className="h-4 w-4" aria-hidden />
                  Create fund
                </SubmitButton>
              </form>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
