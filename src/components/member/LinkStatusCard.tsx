import { CloudOff, Loader, MailCheck, type LucideIcon } from "lucide-react";
import type { MemberSession } from "@/app/app/session";

/**
 * Explains why church screens are empty while a login isn't tied to its member record yet.
 * Shows nothing once linked, which is what every confirmed sign-up should be.
 */
export function LinkStatusCard({ member }: { member: MemberSession }) {
  const { link } = member;

  if (link.status === "linked") return null;

  if (link.status === "unconfirmed") {
    return (
      <Notice icon={MailCheck} title="Confirm your email to finish">
        We sent a link to <span className="font-semibold text-foreground">{member.email}</span>. Open it, then come back.
      </Notice>
    );
  }

  if (link.status === "pending") {
    return (
      <Notice icon={Loader} title="Setting up your account">
        This takes a moment. Open the app again shortly and everything will be ready.
      </Notice>
    );
  }

  return (
    <Notice icon={CloudOff} title="We couldn't load your church record">
      This is usually the connection. It will try again the next time you open the app.
    </Notice>
  );
}

function Notice({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-muted">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted">{children}</p>
      </div>
    </section>
  );
}
