import { Card, Field, SelectField } from "@/components/admin/ui";

export type MemberDefaults = {
  first_name?: string;
  last_name?: string;
  preferred_name?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  email?: string | null;
  address_line_1?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  join_date?: string | null;
  branch_id?: string | null;
  email_opt_in?: boolean;
};

const v = (value: string | null | undefined) => value ?? undefined;

/**
 * The cards shared by the add-member and edit-member forms. Status is only on
 * the add form: an existing member's status has its own control on their page.
 */
export function MemberFields({
  values = {},
  withStatus,
  branches = [],
}: {
  values?: MemberDefaults;
  withStatus?: boolean;
  /** Offered as a choice only when the church has more than one. */
  branches?: { id: string; name: string }[];
}) {
  return (
    <>
      <Card title="Personal details">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="First name" name="first_name" required autoComplete="off" defaultValue={v(values.first_name)} />
          <Field label="Last name" name="last_name" required autoComplete="off" defaultValue={v(values.last_name)} />
          <Field label="Preferred name" name="preferred_name" hint="what they like to be called" defaultValue={v(values.preferred_name)} />
          <Field label="Date of birth" name="date_of_birth" type="date" defaultValue={v(values.date_of_birth)} />
          <Field label="Phone" name="phone" type="tel" placeholder="0803 000 0000" defaultValue={v(values.phone)} />
          <Field label="Email" name="email" type="email" defaultValue={v(values.email)} />
        </div>
      </Card>

      <Card title="Address">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Street address" name="address_line_1" defaultValue={v(values.address_line_1)} />
          </div>
          <Field label="City or area" name="city" defaultValue={v(values.city)} />
          <Field label="State" name="region" defaultValue={v(values.region)} />
          <Field label="Country" name="country" defaultValue={values.country ?? "Nigeria"} />
        </div>
      </Card>

      <Card title="Church details">
        <div className="grid gap-4 md:grid-cols-2">
          {withStatus && (
            <SelectField
              label="Status"
              name="membership_status"
              defaultValue="active"
              options={[
                { value: "active", label: "Active member" },
                { value: "visitor", label: "Visitor" },
                { value: "inactive", label: "Inactive" },
                { value: "transferred", label: "Transferred" },
              ]}
            />
          )}
          <Field label="Date joined" name="join_date" type="date" defaultValue={v(values.join_date)} />
          {branches.length > 1 && (
            <SelectField
              label="Branch"
              name="branch_id"
              defaultValue={values.branch_id ?? ""}
              placeholder="No branch"
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          )}
        </div>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-surface/60 p-3 text-sm">
          <input type="checkbox" name="email_opt_in" defaultChecked={values.email_opt_in ?? true} className="mt-0.5 h-4 w-4 accent-navy" />
          <span>
            <span className="block font-medium text-foreground">Happy to receive church emails</span>
            <span className="block text-xs text-muted">Untick if they would rather not hear from us by email.</span>
          </span>
        </label>
      </Card>
    </>
  );
}
