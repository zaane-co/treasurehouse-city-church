import { Field, SelectField } from "@/components/admin/ui";

export type GroupDefaults = {
  name?: string;
  category?: string;
  description?: string;
  leaderId?: string;
  meetingDay?: string;
  meetingTime?: string;
  location?: string;
};

/** The fields shared by the new-group and edit-group forms. */
export function GroupFields({
  people,
  values = {},
}: {
  people: { id: string; first_name: string; last_name: string }[];
  values?: GroupDefaults;
}) {
  return (
    <>
      <Field label="Name" name="name" required placeholder="Choir" defaultValue={values.name} />
      <SelectField
        label="Type"
        name="category"
        defaultValue={values.category ?? "cell"}
        options={[
          { value: "department", label: "Department" },
          { value: "ministry", label: "Ministry" },
          { value: "cell", label: "Cell or small group" },
          { value: "team", label: "Service team" },
        ]}
      />
      <Field label="Description" name="description" defaultValue={values.description} />
      <SelectField
        label="Leader"
        name="leader_member_id"
        placeholder="Assign later"
        defaultValue={values.leaderId}
        options={people.map((p) => ({ value: p.id, label: `${p.first_name} ${p.last_name}` }))}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Meeting day" name="meeting_day" placeholder="Wednesday" defaultValue={values.meetingDay} />
        <Field label="Time" name="meeting_time" placeholder="6:00 PM" defaultValue={values.meetingTime} />
      </div>
      <Field label="Location" name="location" defaultValue={values.location} />
    </>
  );
}
