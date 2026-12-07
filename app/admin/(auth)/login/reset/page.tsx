import { ResetForm } from "@/components/admin/auth/ResetForms";

export const metadata = { title: "New password" };

/** Better Auth sends the emailed link here with ?token=, or ?error=INVALID_TOKEN when it's used or expired. */
export default async function ResetPage(props: PageProps<"/admin/login/reset">) {
  const search = await props.searchParams;
  const token = typeof search.token === "string" ? search.token : null;
  return <ResetForm token={token} invalid={typeof search.error === "string"} />;
}
