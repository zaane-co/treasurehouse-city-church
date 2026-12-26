"use client";

import { useFormStatus } from "react-dom";
import { Loader2, LogOut } from "lucide-react";
import { signOutMember } from "@/app/(auth)/actions";
import { removePushSubscription } from "@/lib/notification-actions";
import { deleteAllQueues } from "@/lib/offline-queue";
import { currentSubscription } from "@/lib/push-client";
import { useOfflineQueue } from "./OfflineQueue";
import { clearOfflineData } from "./pwa";
import { deleteAllStudyData } from "@/lib/study-store";
import { syncNow } from "./study/StudyProvider";

function Label() {
  const { pending } = useFormStatus();
  return (
    <>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogOut className="h-4 w-4" aria-hidden />}
      {pending ? "Signing out" : "Sign out"}
    </>
  );
}

/** Stops this phone getting the signed-out person's notifications. Never blocks signing out. */
async function forgetPush() {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await removePushSubscription(sub.endpoint);
    await sub.unsubscribe();
  } catch {
    // Signing out still goes ahead.
  }
}

/**
 * Sends any highlights or notes still waiting (for up to four seconds), then removes this
 * phone's copy. They stay safe on the server and come back at the next sign-in.
 */
async function keepStudyThenForget(userId: string) {
  try {
    await Promise.race([syncNow(userId), new Promise((resolve) => setTimeout(resolve, 4000))]);
  } catch {
    // Signing out still goes ahead.
  }
  await deleteAllStudyData([userId]);
}

/**
 * Signs out, first clearing everything the app kept on this phone (saved files, waiting
 * changes and notifications), so the next person to use it starts clean.
 */
export function SignOutButton({ userId }: { userId: string }) {
  const { waiting } = useOfflineQueue();

  return (
    <form
      action={async () => {
        await Promise.all([clearOfflineData(), deleteAllQueues([userId]), forgetPush(), keepStudyThenForget(userId)]);
        await signOutMember();
      }}
      className="mt-5"
    >
      {waiting > 0 && (
        <p role="alert" className="mb-2 rounded-xl bg-accent/40 px-3.5 py-3 text-sm text-accent-ink">
          {waiting === 1 ? "1 change hasn't" : `${waiting} changes haven't`} been sent yet. Signing out now removes{" "}
          {waiting === 1 ? "it" : "them"} from this phone. Connect to the internet first to keep {waiting === 1 ? "it" : "them"}.
        </p>
      )}
      <button
        type="submit"
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card px-4 text-sm font-semibold text-danger hover:bg-danger/5"
      >
        <Label />
      </button>
    </form>
  );
}
