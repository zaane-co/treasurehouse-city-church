import { Field, TextAreaField } from "@/components/admin/ui";

export type EventDefaults = {
  title?: string;
  startsAt?: string;
  endsAt?: string;
  location?: string;
  capacity?: number | null;
  description?: string;
  rsvpEnabled?: boolean;
};

/** The fields shared by the new-event and edit-event forms. Times are Lagos time. */
export function EventFields({ values = {} }: { values?: EventDefaults }) {
  return (
    <>
      <Field label="Title" name="title" required placeholder="Youth Conference" defaultValue={values.title} />
      <Field label="Starts" name="starts_at" type="datetime-local" required defaultValue={values.startsAt} />
      <Field label="Ends" name="ends_at" type="datetime-local" hint="(optional)" defaultValue={values.endsAt} />
      <Field label="Location" name="location" placeholder="Main auditorium" defaultValue={values.location} />
      <Field
        label="Capacity"
        name="capacity"
        type="number"
        hint="Leave empty for no limit."
        defaultValue={values.capacity ?? undefined}
      />
      <TextAreaField label="Description" name="description" rows={3} defaultValue={values.description} />
      <label className="flex items-start gap-3 rounded-lg border border-border bg-surface/60 p-3 text-sm">
        <input
          type="checkbox"
          name="rsvp_enabled"
          defaultChecked={values.rsvpEnabled ?? true}
          className="mt-0.5 h-4 w-4 accent-navy"
        />
        <span>
          <span className="block font-medium text-foreground">Allow RSVPs</span>
          <span className="block text-xs text-muted">People can say they are coming.</span>
        </span>
      </label>
    </>
  );
}
