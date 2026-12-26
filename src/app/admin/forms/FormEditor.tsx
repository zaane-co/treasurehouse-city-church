"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react";
import {
  MAX_QUESTIONS,
  formTypeLabels,
  formTypes,
  questionTypeLabels,
  questionTypes,
  type FormType,
  type Question,
  type QuestionType,
} from "@/lib/intake";

const typeHelp: Record<FormType, string> = {
  visitor: "First-timers and guests. Approved entries join Members as visitors.",
  new_convert: "People who gave their life to Christ. Approved entries join as visitors, with today as their decision date.",
  member: "Existing or joining members. Approved entries join Members as active.",
};

const fixedFields = ["First and last name", "Phone number or email", "Gender", "Area they live in", "Prayer request"];

const input =
  "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent-dark focus:ring-2 focus:ring-accent/60";

type Draft = Question & { optionsText: string };

function toDraft(q: Question): Draft {
  return { ...q, optionsText: q.options.join("\n") };
}

export function FormEditor({
  action,
  submitLabel,
  defaults,
  showPublish,
}: {
  action: (form: FormData) => Promise<void>;
  submitLabel: string;
  defaults: {
    id?: string;
    title?: string;
    description?: string | null;
    form_type?: FormType;
    closes_at_local?: string;
    questions?: Question[];
  };
  showPublish?: boolean;
}) {
  const [type, setType] = useState<FormType>(defaults.form_type ?? "visitor");
  const [questions, setQuestions] = useState<Draft[]>((defaults.questions ?? []).map(toDraft));

  const serialised = JSON.stringify(
    questions.map(({ optionsText, ...q }) => ({
      ...q,
      options: q.type === "choice" ? optionsText.split("\n").map((o) => o.trim()).filter(Boolean) : [],
    }))
  );

  function update(i: number, patch: Partial<Draft>) {
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  }
  function move(i: number, by: number) {
    setQuestions((qs) => {
      const next = [...qs];
      const [q] = next.splice(i, 1);
      next.splice(i + by, 0, q);
      return next;
    });
  }
  function add() {
    setQuestions((qs) => [
      ...qs,
      { id: `q${Date.now().toString(36)}`, label: "", type: "text", required: false, options: [], optionsText: "" },
    ]);
  }

  return (
    <form action={action} className="space-y-6">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <input type="hidden" name="questions" value={serialised} />
      <input type="hidden" name="form_type" value={type} />

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="font-semibold text-foreground">About the form</h2>
        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-foreground">
            Title
            <input
              name="title"
              required
              maxLength={120}
              defaultValue={defaults.title}
              placeholder="e.g. Sunday first-timers"
              className={input}
            />
          </label>

          <fieldset>
            <legend className="text-sm font-medium text-foreground">Who is it for?</legend>
            <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
              {formTypes.map((t) => (
                <label
                  key={t}
                  className={`cursor-pointer rounded-lg border p-3.5 transition-colors ${
                    type === t ? "border-accent-dark bg-accent/30 ring-1 ring-accent-dark" : "border-border hover:bg-surface"
                  }`}
                >
                  <input
                    type="radio"
                    name="form_type_choice"
                    value={t}
                    checked={type === t}
                    onChange={() => setType(t)}
                    className="sr-only"
                  />
                  <span className="block text-sm font-semibold text-foreground">{formTypeLabels[t]}</span>
                  <span className="mt-1 block text-xs text-muted">{typeHelp[t]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block text-sm font-medium text-foreground">
            Welcome message <span className="font-normal text-muted">(optional, shown at the top)</span>
            <textarea
              name="description"
              rows={3}
              maxLength={1000}
              defaultValue={defaults.description ?? ""}
              placeholder="We're so glad you came. Tell us a little about yourself so we can stay in touch."
              className={input}
            />
          </label>

          <label className="block text-sm font-medium text-foreground sm:max-w-xs">
            Stop taking entries on <span className="font-normal text-muted">(optional, Lagos time)</span>
            <input type="datetime-local" name="closes_at" defaultValue={defaults.closes_at_local} className={input} />
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <h2 className="font-semibold text-foreground">Questions</h2>
        <p className="mt-1 text-sm text-muted">Every form asks these. Add your own below.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {[...fixedFields, ...(type === "member" ? [] : ["How they heard about us"])].map((f) => (
            <li key={f} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-medium text-muted">
              <Lock className="h-3 w-3" aria-hidden />
              {f}
            </li>
          ))}
        </ul>

        <ol className="mt-5 space-y-3">
          {questions.map((q, i) => (
            <li key={q.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="mt-2.5 text-xs font-semibold text-muted">{i + 1}.</span>
                <label className="min-w-48 flex-1 text-sm font-medium text-foreground">
                  <span className="sr-only">Question {i + 1}</span>
                  <input
                    value={q.label}
                    onChange={(e) => update(i, { label: e.target.value })}
                    placeholder="Your question"
                    maxLength={200}
                    className={`${input} mt-0`}
                  />
                </label>
                <label className="text-sm">
                  <span className="sr-only">Answer type</span>
                  <select
                    value={q.type}
                    onChange={(e) => update(i, { type: e.target.value as QuestionType })}
                    className={`${input} mt-0 w-auto`}
                  >
                    {questionTypes.map((t) => (
                      <option key={t} value={t}>
                        {questionTypeLabels[t]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-1">
                  <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Move down" disabled={i === questions.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Remove question" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </div>
              {q.type === "choice" && (
                <label className="mt-3 block pl-6 text-xs font-medium text-muted">
                  Choices, one per line (at least two)
                  <textarea
                    value={q.optionsText}
                    onChange={(e) => update(i, { optionsText: e.target.value })}
                    rows={3}
                    placeholder={"Youth\nWomen\nMen"}
                    className={input}
                  />
                </label>
              )}
              <label className="mt-3 flex items-center gap-2 pl-6 text-sm text-foreground">
                <input type="checkbox" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} />
                Must be answered
              </label>
            </li>
          ))}
        </ol>

        {questions.length < MAX_QUESTIONS ? (
          <button
            type="button"
            onClick={add}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-surface"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add a question
          </button>
        ) : (
          <p className="mt-4 text-sm text-muted">That&apos;s the most questions a form can have ({MAX_QUESTIONS}).</p>
        )}
        <p className="mt-3 text-xs text-muted">Questions left blank, or choices with fewer than two options, are left out when you save.</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        {showPublish ? (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" name="publish" defaultChecked />
            Publish now, so the link works straight away
          </label>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy/90"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg p-2 text-muted hover:bg-surface hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
