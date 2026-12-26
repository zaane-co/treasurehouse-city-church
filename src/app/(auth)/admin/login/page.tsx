import type { Metadata } from "next";
import Link from "next/link";
import { googleStaff, signInStaff } from "../../actions";
import { firstParam } from "@/lib/format";
import { AuthShell } from "../../AuthShell";
import { SignInForm } from "../../SignInForm";

// Lives in the (auth) group, not under app/admin, so the dashboard's access check doesn't wrap it.
export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;

  return (
    <AuthShell
      staff
      title="Staff sign in"
      subtitle="Church dashboard for pastors, administrators and finance."
      error={firstParam(params.error)}
      notice={firstParam(params.notice)}
      footer={
        <>
          Church member?{" "}
          <Link href="/login" className="font-medium text-accent-ink hover:underline">
            Sign in here
          </Link>
        </>
      }
    >
      <SignInForm google={googleStaff} password={signInStaff} forgotHref="/forgot-password?for=staff" />
    </AuthShell>
  );
}
