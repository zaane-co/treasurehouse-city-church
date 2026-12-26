import type { Metadata, Viewport } from "next";
import { Playfair_Display, Poppins } from "next/font/google";
import { MemberShell } from "@/components/member/MemberShell";
import { ServiceWorker } from "@/components/member/ServiceWorker";
import { textSizePx } from "@/lib/member-prefs";
import { ProblemScreen } from "@/components/member/ProblemScreen";
import { RetryLink } from "@/components/member/RetryLink";
import { ConnectionError, getMemberSession, type MemberSession } from "./session";
import { readPreferences } from "./preferences";
import { createClient } from "@/lib/supabase/server";
import "./member-theme.css";

// The member app's own type, loaded only inside /app: Poppins for reading and controls,
// Playfair Display (italic) for scripture.
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], style: ["normal", "italic"] });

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

  const unread = await unreadCount();

  return (
    <>
      {/* The text-size setting scales every rem in the app. It is only rendered inside /app. */}
      {px !== 16 && <style>{`html{font-size:${px}px}`}</style>}
      <ServiceWorker />
      <div className={`${poppins.variable} ${playfair.variable} contents`}>
        <MemberShell userId={member.userId} name={member.name} initials={member.initials} theme={prefs.theme} showLeader={member.ledGroups.length > 0} unread={unread}>
          {children}
        </MemberShell>
      </div>
    </>
  );
}

/** Unread inbox messages for the bell. A failed count shows no badge rather than an error. */
async function unreadCount() {
  try {
    const supabase = await createClient();
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
    return count ?? 0;
  } catch {
    return 0;
  }
}
