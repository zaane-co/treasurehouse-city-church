import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth";
import { PageHeader } from "@/components/admin/ui";
import { lagosToday } from "@/lib/devotionals";
import { SermonForm } from "../SermonForm";
import { seriesInUse } from "../series";

export const metadata: Metadata = { title: "Add a sermon" };

const HREF = "/admin/sermons";

export default async function NewSermonPage() {
  const profile = await requireAccess(HREF);
  const seriesOptions = await seriesInUse(profile.organizationId);

  return (
    <>
      <PageHeader
        title="Add a sermon"
        description="Paste the YouTube link, check the video, add the details, then publish or save a draft."
        back={{ href: HREF, label: "Sermons" }}
      />
      <SermonForm
        seriesOptions={seriesOptions}
        initial={{ link: "", title: "", speaker: "", series: "", preachedOn: lagosToday(), tags: "", description: "" }}
      />
    </>
  );
}
