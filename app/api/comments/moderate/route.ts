import { escapeHtml } from "@/lib/email";
import { getComment, setStatus, UUID_RE, verifyModeration, type ModerationAction } from "@/lib/comments";

/*
 * One-click moderation from the notification email.
 * GET only shows a confirmation page: mail scanners open links in emails,
 * so the change itself happens on the POST from that page's button.
 */

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;color:#111}
blockquote{white-space:pre-wrap;border-left:3px solid #ccc;margin:1rem 0;padding-left:12px}
button{font:inherit;padding:.6rem 1.2rem;border:1px solid #111;background:#111;color:#fff;cursor:pointer}
a{color:inherit}</style></head><body>${body}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

type Params = { id: string; action: ModerationAction; sig: string };

function read(params: URLSearchParams): Params | null {
  const id = params.get("id") ?? "";
  const action = params.get("action");
  const sig = params.get("sig") ?? "";
  if (!UUID_RE.test(id) || (action !== "approve" && action !== "reject") || !sig) return null;
  if (!verifyModeration(id, action, sig)) return null;
  return { id, action, sig };
}

export async function GET(request: Request) {
  const p = read(new URL(request.url).searchParams);
  if (!p) return page("Link not valid", "<h1>This link isn't valid.</h1>", 403);
  const c = await getComment(p.id);
  if (!c) return page("Not found", "<h1>That comment no longer exists.</h1>", 404);
  const verb = p.action === "approve" ? "Approve" : "Reject";
  return page(
    `${verb} comment`,
    `<h1>${verb} this comment?</h1>
     <p><strong>${escapeHtml(c.name)}</strong> on ${escapeHtml(c.photoId)} · currently <em>${c.status}</em></p>
     <blockquote>${escapeHtml(c.body)}</blockquote>
     <form method="post"><input type="hidden" name="id" value="${p.id}"><input type="hidden" name="action" value="${p.action}">
     <input type="hidden" name="sig" value="${escapeHtml(p.sig)}"><button type="submit">${verb}</button></form>
     <p><a href="/admin/comments">All comments</a></p>`,
  );
}

export async function POST(request: Request) {
  const form = await request.formData();
  const p = read(new URLSearchParams([...form.entries()].map(([k, v]) => [k, String(v)])));
  if (!p) return page("Link not valid", "<h1>This link isn't valid.</h1>", 403);
  const ok = await setStatus(p.id, p.action === "approve" ? "approved" : "rejected");
  if (!ok) return page("Not found", "<h1>That comment no longer exists.</h1>", 404);
  return page(
    "Done",
    `<h1>Comment ${p.action === "approve" ? "approved" : "rejected"}.</h1>
     <p>${p.action === "approve" ? "It will show on the site within about 30 seconds." : "It won't be shown."}</p>
     <p><a href="/admin/comments">All comments</a></p>`,
  );
}
