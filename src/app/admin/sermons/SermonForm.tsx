"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Clapperboard, Loader2, Save, Send, XCircle } from "lucide-react";
import { buttonClass } from "@/components/admin/buttons";
import { inputClass } from "@/components/admin/ui";
import { parseVideo } from "@/lib/sermons/video";
import { parseTags, sermonLimits, type SermonValues } from "@/lib/sermon-view";
import { saveSermon, type SermonSaveState } from "./actions";

type Key = keyof SermonValues;

const steps = [
  { title: "Open the sermon on YouTube", text: "On a computer or the YouTube app, open the video. It can be public or unlisted. Private videos won't play for members." },
  { title: "Press Share", text: "Under the video, press Share. On a computer you can also use Share → Embed; either works." },
  { title: "Copy the link", text: "Press Copy. The link looks like youtu.be/abc123XYZ00 or youtube.com/watch?v=… An embed code starting with <iframe is fine too." },
  { title: "Paste it here", text: "Paste into the box. The video appears straight away so you can check it's the right one." },
  { title: "Add the details and publish", text: "Fill in the title, speaker and series, then Publish. It shows in the app's Media tab and on the website at once." },
];

/**
 * The sermon form (roadmap 1.10): paste a YouTube link or embed code, see the video at once, add
 * the details, then save a draft or publish. Only the video's id is saved.
 */
export function SermonForm({
  id,
  updatedAt,
  status,
  initial,
  seriesOptions,
}: {
  id?: string;
  updatedAt?: string;
  status?: "draft" | "published";
  initial: SermonValues;
  seriesOptions: string[];
}) {
  const [state, action, pending] = useActionState<SermonSaveState, FormData>(saveSermon, {});
  // Kept in state so a failed save never clears what was typed.
  const [values, setValues] = useState(initial);
  const errors = state.errors ?? {};
  const video = values.link.trim() ? parseVideo(values.link) : null;
  const tags = parseTags(values.tags);

  const set = (key: Key) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const error = (key: Key) =>
    errors[key] ? (
      <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-danger">
        <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
        {errors[key]}
      </span>
    ) : null;
  const label = (text: string, required?: boolean, hint?: string) => (
    <span className="flex items-baseline gap-1.5">
      {text}
      {required && <span className="text-danger">*</span>}
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </span>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <form action={action} className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 lg:p-6">
        {id && <input type="hidden" name="id" value={id} />}
        {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}

        {state.message && (
          <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {state.message}
          </p>
        )}

        <label className="block text-sm font-medium text-foreground">
          {label("YouTube link or embed code", true)}
          <textarea
            name="link"
            rows={2}
            value={values.link}
            onChange={set("link")}
            placeholder="https://youtu.be/…  or  <iframe src=&quot;https://www.youtube.com/embed/…&quot;>"
            spellCheck={false}
            className={`${inputClass} font-mono text-[0.8rem]`}
            aria-invalid={Boolean(errors.link) || undefined}
          />
          {error("link")}
        </label>

        {values.link.trim() &&
          (video ? (
            <div className="flex flex-col gap-2 rounded-xl border border-success/30 bg-success/5 p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden /> Found the video ({video.id}). Check it&apos;s the right one.
              </p>
              <div className="aspect-video overflow-hidden rounded-lg bg-black">
                <iframe
                  key={video.id}
                  src={`${video.embedUrl}${video.embedUrl.includes("?") ? "&" : "?"}rel=0`}
                  title="Video preview"
                  allow="encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            </div>
          ) : (
            <p className="flex items-start gap-1.5 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-sm text-[#8a5a10]">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              That doesn&apos;t look like a YouTube video link. Copy it from the video&apos;s Share button (see the steps).
            </p>
          ))}

        <label className="block text-sm font-medium text-foreground">
          {label("Title", true)}
          <input name="title" value={values.title} onChange={set("title")} maxLength={sermonLimits.title} className={inputClass} aria-invalid={Boolean(errors.title) || undefined} />
          {error("title")}
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium text-foreground">
            {label("Speaker", false, "(optional)")}
            <input name="speaker" value={values.speaker} onChange={set("speaker")} maxLength={sermonLimits.speaker} placeholder="Pastor …" className={inputClass} />
            {error("speaker")}
          </label>
          <label className="block text-sm font-medium text-foreground">
            {label("Date preached", false, "(optional)")}
            <input type="date" name="preached_on" value={values.preachedOn} onChange={set("preachedOn")} className={inputClass} />
            {error("preachedOn")}
          </label>
        </div>

        <label className="block text-sm font-medium text-foreground">
          {label("Series", false, "(optional, to group sermons)")}
          <input name="series" value={values.series} onChange={set("series")} maxLength={sermonLimits.series} list="sermon-series" placeholder="e.g. The Book of Acts" className={inputClass} />
          <datalist id="sermon-series">
            {seriesOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          {error("series")}
        </label>

        <label className="block text-sm font-medium text-foreground">
          {label("Tags", false, "(optional, separated by commas)")}
          <input name="tags" value={values.tags} onChange={set("tags")} placeholder="faith, prayer, holy spirit" className={inputClass} />
          {tags.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
                  #{t}
                </span>
              ))}
            </span>
          )}
          {error("tags")}
        </label>

        <label className="block text-sm font-medium text-foreground">
          {label("Description", false, "(optional)")}
          <textarea name="description" rows={4} value={values.description} onChange={set("description")} maxLength={sermonLimits.description} className={inputClass} />
          {error("description")}
        </label>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
          <button type="submit" name="intent" value="published" disabled={pending} className={buttonClass("primary")}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            {status === "published" ? "Save changes" : "Publish"}
          </button>
          <button type="submit" name="intent" value="draft" disabled={pending} className={buttonClass("secondary")}>
            <Save className="h-4 w-4" aria-hidden />
            {status === "published" ? "Unpublish (back to draft)" : "Save draft"}
          </button>
          <span className="text-xs text-muted">Published sermons show in the app and on the website straight away.</span>
        </div>
      </form>

      <aside className="rounded-xl border border-border bg-card p-5 xl:sticky xl:top-6">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <Clapperboard className="h-5 w-5 text-accent-ink" aria-hidden /> How to add a sermon
        </p>
        <ol className="mt-4 flex flex-col gap-4">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-accent">{i + 1}</span>
              <span>
                <span className="block text-sm font-semibold text-foreground">{s.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-lg bg-surface px-3 py-2.5 text-xs text-muted">
          Live services: paste the live stream&apos;s link once it has started, or after it ends. YouTube keeps the same link for the recording.
        </p>
      </aside>
    </div>
  );
}
