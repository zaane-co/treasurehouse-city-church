import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Clapperboard, Plus, Search } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/format";
import { searchTerm } from "@/lib/actions";
import { lengthLabel, preachedLabel, toSermonView, sermonColumns, type SermonRow } from "@/lib/sermon-view";
import { Badge, EmptyState, Flash, LinkButton, PageHeader, inputClass } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Sermons" };

const HREF = "/admin/sermons";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/** The sermon library in the dashboard (roadmap 1.10): drafts and published sermons, newest first. */
export default async function AdminSermonsPage({ searchParams }: Props) {
  const profile = await requireAccess(HREF);
  const params = await searchParams;
  const q = searchTerm(firstParam(params.q)).slice(0, 80);
  const show = firstParam(params.show);
  const db = await createClient();

  let query = db
    .from("sermons")
    .select(sermonColumns)
    .eq("organization_id", profile.organizationId)
    .order("preached_on", { ascending: false, nullsFirst: true })
    .order("updated_at", { ascending: false })
    .limit(200);
  if (show === "draft" || show === "published") query = query.eq("status", show);
  if (q) query = query.or(`title.ilike.%${q}%,speaker.ilike.%${q}%,series.ilike.%${q}%`);
  const [{ data, error }, counts] = await Promise.all([
    query,
    db.from("sermons").select("status").eq("organization_id", profile.organizationId).limit(5000),
  ]);
  const sermons = ((data ?? []) as SermonRow[]).map(toSermonView);
  const published = (counts.data ?? []).filter((r) => r.status === "published").length;
  const drafts = (counts.data ?? []).length - published;

  const tab = (value: string | undefined, label: string, count: number) => {
    const active = (show ?? "") === (value ?? "");
    const href = value ? `${HREF}?show=${value}` : HREF;
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-navy text-white" : "text-muted hover:bg-surface hover:text-foreground"}`}
      >
        {label}
        <span className={`rounded-full px-1.5 text-xs ${active ? "bg-white/20" : "bg-surface"}`}>{count}</span>
      </Link>
    );
  };

  return (
    <>
      <PageHeader
        title="Sermons"
        description="YouTube sermons for the app's Media tab and the website's Sermons page."
        action={
          <LinkButton href={`${HREF}/new`}>
            <Plus className="h-4 w-4" aria-hidden /> Add a sermon
          </LinkButton>
        }
      />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />
      {error && <Flash error="Could not load the sermons. Reload the page." />}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Show" className="flex flex-wrap gap-1">
          {tab(undefined, "All", published + drafts)}
          {tab("published", "Published", published)}
          {tab("draft", "Drafts", drafts)}
        </nav>
        <Form action={HREF} role="search" className="relative w-full lg:max-w-xs">
          {show && <input type="hidden" name="show" value={show} />}
          <Search className="pointer-events-none absolute left-3 top-1/2 mt-[3px] h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input name="q" type="search" defaultValue={q} placeholder="Search title, speaker, series" aria-label="Search sermons" className={`${inputClass} pl-9`} />
        </Form>
      </div>

      {sermons.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={Clapperboard}
            title={q || show ? "No sermons match" : "No sermons yet"}
            text={q || show ? "Try another search, or show all." : "Paste a YouTube link to add the first one. It takes about a minute."}
            action={!q && !show ? <LinkButton href={`${HREF}/new`}>Add a sermon</LinkButton> : undefined}
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {sermons.map((s) => (
            <li key={s.id}>
              <Link href={`${HREF}/${s.id}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card hover:border-accent-dark">
                <span className="relative block aspect-video bg-navy">
                  {/* YouTube's own picture of the video. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.video.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute left-2 top-2">
                    <Badge tone={s.status === "published" ? "success" : "neutral"}>{s.status === "published" ? "Published" : "Draft"}</Badge>
                  </span>
                  {lengthLabel(s.durationSeconds) && (
                    <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-white">{lengthLabel(s.durationSeconds)}</span>
                  )}
                </span>
                <span className="flex flex-1 flex-col gap-1 p-4">
                  {s.series && <span className="text-xs font-semibold uppercase tracking-wide text-accent-ink">{s.series}</span>}
                  <span className="line-clamp-2 font-semibold text-foreground group-hover:underline">{s.title}</span>
                  <span className="text-sm text-muted">{[s.speaker, preachedLabel(s.preachedOn)].filter(Boolean).join(" · ") || "No speaker or date yet"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
