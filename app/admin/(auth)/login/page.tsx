import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/auth/LoginForm";
import { SignOutButton } from "@/components/admin/auth/SignOutButton";
import { getAdminSession, gateFor } from "@/lib/admin/auth";
import { safeNext } from "@/lib/admin/auth-rules";

export const metadata = { title: "Sign in" };

export default async function LoginPage(props: PageProps<"/admin/login">) {
  const search = await props.searchParams;
  const next = typeof search.next === "string" ? search.next : null;
  const session = await getAdminSession();
  const gate = gateFor(session);

  // Already in: straight on.
  if (gate === "ok") redirect(safeNext(next));
  if (gate === "setup") redirect("/admin/security/setup");

  if (gate === "forbidden") {
    return (
      <div>
        <h1 className="m-0 font-serif text-[32px] font-normal">Not an admin account</h1>
        <p className="mt-4 text-[15px] text-ink-2">
          You’re signed in as <strong className="text-ink">{session!.user.email}</strong>, which can’t use the admin.
        </p>
        <div className="mt-8">
          <SignOutButton label="Sign out and use another account" />
        </div>
      </div>
    );
  }

  return <LoginForm next={next} />;
}
