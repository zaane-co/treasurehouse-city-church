/**
 * Public intake forms: the shared rules for the form builder, the public page and the review queue.
 * Plain functions only, so both server and client code can import them.
 */

export const formTypes = ["visitor", "new_convert", "member"] as const;
export type FormType = (typeof formTypes)[number];

export const formTypeLabels: Record<FormType, string> = {
  visitor: "Visitors",
  new_convert: "New converts",
  member: "Members",
};

/** What an approved entry becomes. New converts start as visitors with a decision date. */
export const statusForType: Record<FormType, "active" | "visitor"> = {
  member: "active",
  visitor: "visitor",
  new_convert: "visitor",
};

export function isFormType(value: unknown): value is FormType {
  return typeof value === "string" && (formTypes as readonly string[]).includes(value);
}

export const questionTypes = ["text", "textarea", "choice", "yesno", "date"] as const;
export type QuestionType = (typeof questionTypes)[number];

export const questionTypeLabels: Record<QuestionType, string> = {
  text: "Short answer",
  textarea: "Long answer",
  choice: "Pick one",
  yesno: "Yes or no",
  date: "Date",
};

export type Question = {
  id: string;
  label: string;
  type: QuestionType;
  required: boolean;
  /** Only for "choice". */
  options: string[];
};

export const MAX_QUESTIONS = 15;

/** Cleans questions from the builder (or the database) into a safe list; drops anything malformed. */
export function parseQuestions(value: unknown): Question[] {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const q = item as Record<string, unknown>;
    const label = typeof q.label === "string" ? q.label.trim().slice(0, 200) : "";
    const type = (questionTypes as readonly string[]).includes(q.type as string) ? (q.type as QuestionType) : null;
    let id = typeof q.id === "string" && /^[a-z0-9_-]{1,40}$/i.test(q.id) ? q.id : "";
    if (!label || !type) continue;
    if (!id || seen.has(id)) id = `q${out.length + 1}_${Math.random().toString(36).slice(2, 7)}`;
    seen.add(id);
    const options =
      type === "choice" && Array.isArray(q.options)
        ? [...new Set(q.options.filter((o): o is string => typeof o === "string").map((o) => o.trim().slice(0, 100)).filter(Boolean))].slice(0, 20)
        : [];
    if (type === "choice" && options.length < 2) continue;
    out.push({ id, label, type, required: q.required === true, options });
    if (out.length >= MAX_QUESTIONS) break;
  }
  return out;
}

export const genderOptions = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
] as const;

export const heardAboutOptions = [
  "A friend or family member",
  "Social media",
  "Walked past the church",
  "Online search",
  "An event or outreach",
  "Other",
] as const;

/** Digits only, Nigerian numbers compared on their last 10 digits (0803… and +234803… match). */
export function phoneKey(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function isPlausiblePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[+\d\s()-]+$/.test(phone.trim());
}

export function isPlausibleEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

/** A short, hard-to-guess public address, such as "visitors-k3x9q2". */
export function makeSlug(title: string) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
  return base ? `${base}-${suffix}` : suffix;
}

export type FormState = "draft" | "open" | "closed";

export function formState(form: { is_published: boolean; closes_at: string | null }, now = new Date()): FormState {
  if (!form.is_published) return "draft";
  if (form.closes_at && new Date(form.closes_at) <= now) return "closed";
  return "open";
}

export function publicPath(slug: string, kiosk = false) {
  return kiosk ? `/f/${slug}?mode=kiosk` : `/f/${slug}`;
}
