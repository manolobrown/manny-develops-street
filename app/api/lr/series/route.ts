import { SERIES } from "@/content/series";
import { requireToken } from "@/lib/lr";
import { withLrLog } from "@/lib/lr-log";

/** Series the plugin can publish into; also used as its "test connection" call. */
async function get(request: Request) {
  const denied = requireToken(request);
  if (denied) return denied;
  return Response.json({ series: SERIES.map((s) => ({ slug: s.slug, title: s.title, code: s.code })) });
}

// Every call is recorded for /admin/lightroom.
export const GET = withLrLog("connection", get);
