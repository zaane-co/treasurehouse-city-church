import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam } from "@/lib/format";
import { Badge, Card, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";
import { sermonColumns, toSermonView, type SermonRow } from "@/lib/sermon-view";
import { SermonForm } from "../SermonForm";
import { seriesInUse } from "../series";
import { deleteSermon } from "../actions";

export const metadata: Metadata = { title: "Edit sermon" };

const HREF = "/admin/sermons";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function EditSermonPage({ params, searchParams }: Props) {
  const profile = await requireAccess(HREF);
  const { id } = await params;
  const query = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = await createClient();
  const [{ data }, seriesOptions] = await Promise.all([
    db.from("sermons").select(`${sermonColumns}, updated_at`).eq("id", id).eq("organization_id", profile.organizationId).maybeSingle(),
    seriesInUse(profile.organizationId),
  ]);
  if (!data) notFound();
  const row = data as SermonRow & { updated_at: string };
  const sermon = toSermonView(row);

  return (
    <>
      <PageHeader
        title={sermon.title}
        description={
          <span className="inline-flex items-center gap-2">
            <Badge tone={sermon.status === "published" ? "success" : "neutral"}>{sermon.status === "published" ? "Published" : "Draft"}</Badge>
            <a href={sermon.video.watchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent-ink hover:underline">
              Open on YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          </span>
        }
        back={{ href: HREF, label: "Sermons" }}
      />
      <Flash error={firstParam(query.error)} notice={firstParam(query.notice)} />

      <SermonForm
        key={row.updated_at}
        id={row.id}
        updatedAt={row.updated_at}
        status={sermon.status}
        seriesOptions={seriesOptions}
        initial={{
          link: sermon.video.watchUrl,
          title: row.title,
          speaker: row.speaker ?? "",
          series: row.series ?? "",
          preachedOn: row.preached_on ?? "",
          tags: (row.tags ?? []).join(", "),
          description: row.description ?? "",
        }}
      />

      <Card title="Delete this sermon" description="It disappears from the app and the website. The video stays on YouTube." className="mt-6 max-w-2xl">
        <form action={deleteSermon}>
          <input type="hidden" name="id" value={row.id} />
          <SubmitButton variant="danger">
            <Trash2 className="h-4 w-4" aria-hidden /> Delete sermon
          </SubmitButton>
        </form>
      </Card>
    </>
  );
}
