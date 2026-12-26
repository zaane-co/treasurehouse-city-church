"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/admin/buttons";

/** Submit button that shows a spinner and blocks double-clicks while its form is sending. */
export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className = "",
  formAction,
}: {
  children: ReactNode;
  /** Sends the form to a different action than the form's own. */
  formAction?: (form: FormData) => void | Promise<void>;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" formAction={formAction} disabled={pending} aria-busy={pending || undefined} className={`${buttonClass(variant, size)} ${className}`}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
