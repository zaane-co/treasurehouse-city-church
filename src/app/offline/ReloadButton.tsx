"use client";

import { useEffect } from "react";

/** Tries again, and goes back to the app by itself as soon as the connection returns. */
export function ReloadButton() {
  useEffect(() => {
    const back = () => window.location.replace("/app");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.location.replace("/app")}
      className="mt-8 min-h-12 rounded-xl bg-accent px-6 text-sm font-semibold text-accent-foreground"
    >
      Try again
    </button>
  );
}
