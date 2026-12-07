import { redirect } from "next/navigation";
import { VerifyForm } from "@/components/admin/auth/VerifyForm";
import { getAdminSession, gateFor } from "@/lib/admin/auth";
import { safeNext } from "@/lib/admin/auth-rules";

export const metadata = { title: "Verify" };

export default async function VerifyPage(props: PageProps<"/admin/login/verify">) {
  const search = await props.searchParams;
  const next = typeof search.next === "string" ? search.next : null;
  // Already through (another tab, a trusted device): straight on.
  if (gateFor(await getAdminSession()) === "ok") redirect(safeNext(next));
  return <VerifyForm next={next} />;
}
