"use server";

import { createClient } from "@/lib/supabase/server";
import {
  formState,
  genderOptions,
  isPlausibleEmail,
  isPlausiblePhone,
  parseQuestions,
} from "@/lib/intake";

export type SubmitState = {
  status: "idle" | "error" | "done";
  message?: string;
  errors?: Record<string, string>;
  /** What was typed, so a failed submit refills the form instead of clearing it. */
  values?: Record<string, string>;
  name?: string;
};

const MIN_FILL_MS = 2500;

function field(form: FormData, key: string, max: number) {
  const v = form.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export async function submitIntake(_prev: SubmitState, form: FormData): Promise<SubmitState> {
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) values[k] = v;

  // Bots fill the hidden field or submit instantly. Tell them it worked and store nothing.
  const started = Number(field(form, "started", 20));
  if (field(form, "company", 200) || !started || Date.now() - started < MIN_FILL_MS) {
    return { status: "done", name: field(form, "first_name", 80) };
  }

  const slug = field(form, "slug", 80);
  const db = await createClient();
  const { data: found } = await db.rpc("public_intake_form", { p_slug: slug });
  const intake = found as { form_type: string; questions: unknown; is_published: boolean; closes_at: string | null } | null;
  if (!intake || formState(intake) !== "open") {
    return { status: "error", message: "This form is no longer taking entries.", values };
  }

  const errors: Record<string, string> = {};
  const firstName = field(form, "first_name", 80);
  const lastName = field(form, "last_name", 80);
  const phone = field(form, "phone", 30);
  const email = field(form, "email", 254).toLowerCase();
  const gender = field(form, "gender", 10);
  if (!firstName) errors.first_name = "Enter a first name.";
  if (!lastName) errors.last_name = "Enter a last name.";
  if (!phone && !email) errors.phone = "Enter a phone number or an email, so we can reach you.";
  if (phone && !isPlausiblePhone(phone)) errors.phone = "That phone number doesn't look right.";
  if (email && !isPlausibleEmail(email)) errors.email = "That email doesn't look right.";
  if (gender && !genderOptions.some((g) => g.value === gender)) errors.gender = "Pick an option.";

  const answers: Record<string, string> = {};
  for (const q of parseQuestions(intake.questions)) {
    const value = field(form, `q_${q.id}`, q.type === "textarea" ? 2000 : 300);
    if (!value) {
      if (q.required) errors[`q_${q.id}`] = "Please answer this.";
      continue;
    }
    if (q.type === "choice" && !q.options.includes(value)) errors[`q_${q.id}`] = "Pick one of the options.";
    else if (q.type === "yesno" && value !== "yes" && value !== "no") errors[`q_${q.id}`] = "Pick yes or no.";
    else if (q.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) errors[`q_${q.id}`] = "Enter a valid date.";
    else answers[q.id] = value;
  }

  if (Object.keys(errors).length > 0) {
    return { status: "error", message: "Please check the highlighted fields.", errors, values };
  }

  // The database checks all of this again (submit_intake), since anyone can call it directly.
  const { error } = await db.rpc("submit_intake", {
    p_slug: slug,
    p_entry: {
      first_name: firstName,
      last_name: lastName,
      phone: phone || null,
      email: email || null,
      gender: gender || null,
      area: field(form, "area", 120) || null,
      heard_about: intake.form_type === "member" ? null : field(form, "heard_about", 120) || null,
      prayer_request: field(form, "prayer_request", 2000) || null,
      answers,
      source: field(form, "mode", 10) === "kiosk" ? "kiosk" : "link",
    },
  });
  if (error) {
    return { status: "error", message: "Something went wrong saving your details. Please try again.", values };
  }

  return { status: "done", name: firstName };
}
