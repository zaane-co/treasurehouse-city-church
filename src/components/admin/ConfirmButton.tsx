"use client";

import type { MouseEvent, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/admin/buttons";

/**
 * A submit button that asks before it sends, for deletes and other changes
 * that cannot be undone. Cancelling the question sends nothing.
 */
export function ConfirmButton({
  children,
  question,
  variant = "danger",
  size = "md",
  className = "",
  formAction,
}: {
  children: ReactNode;
  /** Shown in the browser's confirm box, such as "Delete this service?". */
  question: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  className?: string;
  formAction?: (form: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  function ask(e: MouseEvent<HTMLButtonElement>) {
    if (!window.confirm(question)) e.preventDefault();
  }
  return (
    <button
      type="submit"
      onClick={ask}
      formAction={formAction}
      disabled={pending}
      aria-busy={pending || undefined}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
