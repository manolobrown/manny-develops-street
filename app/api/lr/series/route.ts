import { SERIES } from "@/content/series";
import { requireToken } from "@/lib/lr";

/** Series the plugin can publish into; also used as its "test connection" call. */
export async function GET(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  return Response.json({ series: SERIES.map((s) => ({ slug: s.slug, title: s.title, code: s.code })) });
}
