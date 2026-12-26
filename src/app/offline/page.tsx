import type { Metadata } from "next";
import Image from "next/image";
import { WifiOff } from "lucide-react";
import { ReloadButton } from "./ReloadButton";

// What the installed app shows when it opens with no connection (public/sw.js serves it).
// It holds no personal data, so it is safe to keep in the offline cache for every account.
export const dynamic = "force-static";
export const metadata: Metadata = { title: "You're offline", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-navy px-6 text-center text-white">
      <Image src="/icons/icon-192.png" alt="" width={72} height={72} className="rounded-2xl" />
      <WifiOff className="mt-8 h-6 w-6 text-accent" aria-hidden />
      <h1 className="mt-3 text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 max-w-xs text-sm text-white/75">
        Check your connection. The app will pick up where you left off when you&apos;re back online.
      </p>
      <ReloadButton />
    </main>
  );
}
