import type { Metadata, Viewport } from "next";
import { MemberShell } from "@/components/member/MemberShell";
import { ServiceWorker } from "@/components/member/ServiceWorker";
import { textSizePx } from "@/lib/member-prefs";
import { ProblemScreen } from "@/components/member/ProblemScreen";
import { RetryLink } from "@/components/member/RetryLink";
import { ConnectionError, getMemberSession, type MemberSession } from "./session";
import { readPreferences } from "./preferences";
import "./member-theme.css";

// Every screen depends on who is signed in.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false },
  // iPhone: open full screen from the home screen, with the app's own icon and name.
  appleWebApp: { capable: true, title: "Treasurehouse", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

// viewportFit "cover" lets the tab bar sit under the iPhone home indicator, padded by the safe area.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141d2f" },
  ],
  viewportFit: "cover",
};

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const prefs = await readPreferences();
  const px = textSizePx[prefs.textSize];

  let member: MemberSession;
  try {
    member = await getMemberSession();
  } catch (e) {
    // A bad connection to the sign-in server: say so and offer to retry, never sign anyone out (0.23).
    if (e instanceof ConnectionError) {
      return (
        <div data-theme={prefs.theme} className="member-app">
          <ProblemScreen title="We can't reach the church right now" text="Check your connection, then try again. You're still signed in.">
            <RetryLink />
          </ProblemScreen>
        </div>
      );
    }
    throw e;
  }

  return (
    <>
      {/* The text-size setting scales every rem in the app. It is only rendered inside /app. */}
      {px !== 16 && <style>{`html{font-size:${px}px}`}</style>}
      <ServiceWorker />
      <MemberShell userId={member.userId} initials={member.initials} theme={prefs.theme} showLeader={member.ledGroups.length > 0}>
        {children}
      </MemberShell>
    </>
  );
}
