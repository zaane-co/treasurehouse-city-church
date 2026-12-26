import type { Metadata } from "next";
import Link from "next/link";
import { Check, Link2, Search, UserCheck } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { searchTerm } from "@/lib/actions";
import { firstParam, formatDateTime } from "@/lib/format";
import { declineRequest, linkRequest, reviewDuplicate } from "./actions";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SubmitButton, buttonClass, inputClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Link requests" };

type Request = {
  id: string;
  reason: string;
  status: "pending" | "needs_review" | "linked" | "declined";
  login_email: string;
  full_name: string | null;
  phone: string | null;
  note: string | null;
  candidate_member_ids: string[];
  created_member_id: string | null;
  created_at: string;
  resolved_at: string | null;
};

type MemberRow = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  membership_status: string;
  created_at: string;
  branches: { name: string } | null;
};

const HREF = "/admin/link-requests";
const FIELDS = "id, reason, status, login_email, full_name, phone, note, candidate_member_ids, created_member_id, created_at, resolved_at";
const MEMBER_FIELDS = "id, first_name, last_name, email, phone, membership_status, created_at, branches(name)";

/**
 * Members are linked to their record automatically when they first open the app (roadmap 0.12,
 * P4). This page is for the few cases staff should look at: a sign-up whose email was on several
 * records (a possible duplicate), and, rarely, a login no church could be found for.
 */
export default async function LinkRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAccess(HREF);
  const params = await searchParams;
  const db = await createClient();

  const [{ data: open }, { data: recent }] = await Promise.all([
    db.from("member_link_requests").select(FIELDS).in("status", ["needs_review", "pending"]).order("created_at").limit(100),
    db
      .from("member_link_requests")
      .select(FIELDS)
      .in("status", ["linked", "declined"])
      .not("resolved_by_profile_id", "is", null)
      .order("resolved_at", { ascending: false })
      .limit(10),
  ]);
  const requests = ((open ?? []) as Request[]).sort((a, b) =>
    a.status === b.status ? 0 : a.status === "needs_review" ? -1 : 1
  );
  const selected = requests.find((r) => r.id === firstParam(params.request)) ?? requests[0];

  // The records involved: the one made at sign-up, the others with the same email, and for a
  // waiting request whatever staff search for.
  const typed = firstParam(params.q);
  const term = selected?.status === "pending" ? searchTerm(typed ?? selected.full_name ?? selected.phone ?? "") : "";
  let created: MemberRow | null = null;
  let candidates: MemberRow[] = [];
  let found: MemberRow[] = [];
  const claimed = new Set<string>();
  if (selected) {
    const ids = [...selected.candidate_member_ids, ...(selected.created_member_id ? [selected.created_member_id] : [])];
    const [c, f] = await Promise.all([
      ids.length ? db.from("members").select(MEMBER_FIELDS).in("id", ids) : Promise.resolve({ data: [] }),
      term
        ? db
            .from("members")
            .select(MEMBER_FIELDS)
            .or(
              term
                .split(/\s+/)
                .flatMap((t) => [`first_name.ilike.%${t}%`, `last_name.ilike.%${t}%`, `email.ilike.%${t}%`, `phone.ilike.%${t}%`])
                .join(",")
            )
            .order("last_name")
            .limit(12)
        : Promise.resolve({ data: [] }),
    ]);
    const rows = (c.data ?? []) as unknown as MemberRow[];
    created = rows.find((m) => m.id === selected.created_member_id) ?? null;
    candidates = rows.filter((m) => m.id !== selected.created_member_id);
    found = ((f.data ?? []) as unknown as MemberRow[]).filter((m) => !rows.some((x) => x.id === m.id));
    const all = [...candidates, ...found].map((m) => m.id);
    if (all.length) {
      const { data: owners } = await db.from("profiles").select("member_id").in("member_id", all);
      for (const o of owners ?? []) if (o.member_id) claimed.add(o.member_id);
    }
  }

  return (
    <>
      <PageHeader
        title="Link requests"
        description="Members are linked to their record automatically when they sign up. Check the few that might be someone already on file."
      />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {requests.length === 0 ? (
        <Card>
          <EmptyState
            icon={UserCheck}
            title="Nothing to check"
            text="When someone signs up with an email that's on more than one member record, they appear here so you can make sure they're linked to the right person."
          />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card title="To check" description={`${requests.length}, oldest first.`} flush>
            <ul className="divide-y divide-border">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`${HREF}?request=${r.id}`}
                    className={`block px-5 py-3 hover:bg-surface ${r.id === selected?.id ? "bg-surface" : ""}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{r.full_name || r.login_email}</span>
                      <Badge tone={r.status === "pending" ? "warning" : "accent"}>
                        {r.status === "pending" ? "Waiting" : "Possible duplicate"}
                      </Badge>
                    </span>
                    <span className="block text-sm text-muted">{r.login_email}</span>
                    <span className="mt-1 block text-xs text-muted">{formatDateTime(r.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          {selected && (
            <div className="space-y-6 xl:col-span-2">
              {selected.status === "needs_review" ? (
                <>
                  <Card
                    title={selected.full_name || selected.login_email}
                    description={`Signed up as ${selected.login_email}, which is on ${candidates.length} other member records. They have full access already, on the new record below.`}
                  >
                    {created ? (
                      <MemberLine member={created} label="Made at sign-up" />
                    ) : (
                      <p className="text-sm text-muted">The record made at sign-up is not in a branch you cover.</p>
                    )}
                    <form action={reviewDuplicate} className="mt-4">
                      <input type="hidden" name="request_id" value={selected.id} />
                      <SubmitButton variant="secondary">
                        <Check className="h-4 w-4" aria-hidden />
                        Keep as a separate person
                      </SubmitButton>
                    </form>
                  </Card>

                  <Card
                    title="Is it one of these?"
                    description="Move them only when you're sure: they'll see that record's giving and attendance, and the new one is marked inactive."
                    flush
                  >
                    <MemberList
                      members={candidates}
                      claimed={claimed}
                      action={reviewDuplicate}
                      requestId={selected.id}
                      button="This is them"
                    />
                  </Card>
                </>
              ) : (
                <>
                  <Card
                    title={selected.full_name || selected.login_email}
                    description="No church could be worked out for this sign-up, so it waits for you to link it."
                  >
                    <dl className="grid gap-3 text-sm sm:grid-cols-3">
                      <Detail label="Signed in as" value={selected.login_email} />
                      <Detail label="Phone" value={selected.phone} />
                      <Detail label="Asked" value={formatDateTime(selected.created_at)} />
                    </dl>
                    {selected.note && <p className="mt-4 rounded-lg bg-surface px-3 py-2 text-sm text-foreground">{selected.note}</p>}
                  </Card>

                  <Card title="Find their member record" flush>
                    <form className="flex gap-2 border-b border-border px-5 py-4" action={HREF}>
                      <input type="hidden" name="request" value={selected.id} />
                      <label className="sr-only" htmlFor="q">
                        Search members
                      </label>
                      <input id="q" name="q" defaultValue={typed ?? term} placeholder="Name, phone or email" className={`${inputClass} mt-0`} />
                      <button type="submit" className={buttonClass("secondary")}>
                        <Search className="h-4 w-4" aria-hidden />
                        Search
                      </button>
                    </form>
                    <MemberList
                      members={[...candidates, ...found]}
                      claimed={claimed}
                      action={linkRequest}
                      requestId={selected.id}
                      button="Link"
                    />
                  </Card>

                  <Card title="Not one of ours?" description="Decline if this login doesn't belong to a member of the church.">
                    <form action={declineRequest} className="space-y-4">
                      <input type="hidden" name="request_id" value={selected.id} />
                      <Field label="Note (optional)" name="note" placeholder="Visitor from another church" />
                      <SubmitButton variant="danger">Decline</SubmitButton>
                    </form>
                  </Card>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {(recent ?? []).length > 0 && (
        <div className="mt-6">
          <Card title="Recently checked" flush>
            <ul className="divide-y divide-border">
              {((recent ?? []) as Request[]).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="text-foreground">{r.full_name || r.login_email}</span>
                  <span className="flex items-center gap-3 text-muted">
                    {r.resolved_at && formatDateTime(r.resolved_at)}
                    <Badge tone={r.status === "linked" ? "success" : "neutral"}>{r.status === "linked" ? "Linked" : "Declined"}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}

function MemberLine({ member, label }: { member: MemberRow; label?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="font-medium text-foreground">
        {member.first_name} {member.last_name} {label && <Badge tone="neutral">{label}</Badge>}
      </p>
      <p className="text-sm text-muted">
        {[member.email, member.phone, member.branches?.name, `on file since ${formatDateTime(member.created_at)}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}

function MemberList({
  members,
  claimed,
  action,
  requestId,
  button,
}: {
  members: MemberRow[];
  claimed: Set<string>;
  action: (form: FormData) => Promise<void>;
  requestId: string;
  button: string;
}) {
  if (members.length === 0) return <EmptyState text="No member records to show. Search, or add them as a member first." />;
  return (
    <ul className="divide-y divide-border">
      {members.map((m) => (
        <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
          <MemberLine member={m} />
          {claimed.has(m.id) ? (
            <Badge tone="neutral">Already linked to a login</Badge>
          ) : (
            <form action={action}>
              <input type="hidden" name="request_id" value={requestId} />
              <input type="hidden" name="member_id" value={m.id} />
              <SubmitButton size="sm">
                <Link2 className="h-4 w-4" aria-hidden />
                {button}
              </SubmitButton>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-foreground">{value || "Not given"}</dd>
    </div>
  );
}
