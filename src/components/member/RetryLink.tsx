"use client";

/** Reloads the current screen; also does so by itself when the phone reconnects. */
import { useEffect } from "react";

export function RetryLink() {
  useEffect(() => {
    const again = () => window.location.reload();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-6 min-h-12 rounded-xl bg-navy px-6 text-sm font-semibold text-white"
    >
      Try again
    </button>
  );
}
