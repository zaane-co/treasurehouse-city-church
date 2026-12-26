"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { markNotificationsRead } from "@/lib/notification-actions";

export function MarkAllRead() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await markNotificationsRead();
            if (!result.ok) return setError(result.error);
            setError(null);
            router.refresh();
          })
        }
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-(--soft-2) px-3.5 text-sm font-semibold text-foreground hover:bg-(--soft-3) disabled:opacity-60"
      >
        <CheckCheck className="h-4 w-4" aria-hidden /> Mark all as read
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
