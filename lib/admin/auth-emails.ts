import "server-only";
import { CONTACT_FROM, escapeHtml, resend } from "@/lib/email";
import { SITE } from "@/lib/site";

/*
 * Emails the admin sign-in sends through Resend (lib/email.ts). Plain and
 * short on purpose: no tracking, no images, one link at most.
 */

const wrap = (body: string) =>
  `<div style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#18140f;max-width:480px">${body}<p style="color:#8a8378;font-size:12px;margin-top:32px">mannydevelops.com admin</p></div>`;

async function send(to: string, subject: string, html: string, text: string) {
  if (!resend) {
    // Local development without RESEND_API_KEY: show it in the terminal instead.
    // Never anywhere else: the text can hold a reset link or a sign-in code.
    if (process.env.NODE_ENV === "development") console.warn(`[auth-email] RESEND_API_KEY not set. To ${to}: ${subject}\n${text}`);
    else console.error(`[auth-email] RESEND_API_KEY not set; couldn't send "${subject}".`);
    return;
  }
  const { error } = await resend.emails.send({ from: CONTACT_FROM, to, subject, html, text });
  if (error) console.error("[auth-email] send failed", subject, error);
}

export async function sendResetPasswordEmail(to: string, url: string) {
  await send(
    to,
    "Reset your admin password",
    wrap(
      `<p>Someone asked to reset the password for the mannydevelops.com admin.</p>
       <p><a href="${escapeHtml(url)}" style="color:#18140f">Choose a new password</a></p>
       <p>The link works once, for 30 minutes. If this wasn't you, ignore this email: your password stays the same, and your second factor is still needed to sign in.</p>`,
    ),
    `Reset your admin password (works once, for 30 minutes):\n${url}\n\nIf this wasn't you, ignore this email.`,
  );
}

export async function sendOtpEmail(to: string, otp: string) {
  await send(
    to,
    `${otp} is your admin sign-in code`,
    wrap(
      `<p>Your code to finish signing in to the mannydevelops.com admin:</p>
       <p style="font-family:ui-monospace,Menlo,monospace;font-size:28px;letter-spacing:6px;margin:16px 0">${escapeHtml(otp)}</p>
       <p>It expires in 5 minutes. If you didn't just sign in, someone has your password: change it from Security.</p>`,
    ),
    `Your admin sign-in code: ${otp}\nIt expires in 5 minutes. If you didn't just sign in, change your password.`,
  );
}

type Device = { ip: string | null; userAgent: string | null; at: Date };

/** "Chrome on macOS" from a user-agent string; good enough for an alert. */
export function describeDevice(ua: string | null): string {
  if (!ua) return "an unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "a browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "an unknown system";
  return `${browser} on ${os}`;
}

export async function sendSignInAlert(to: string, d: Device) {
  const when = d.at.toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" });
  const device = describeDevice(d.userAgent);
  await send(
    to,
    "New sign-in to your admin",
    wrap(
      `<p>Your mannydevelops.com admin was just signed in to.</p>
       <p><strong>${escapeHtml(device)}</strong><br>${escapeHtml(when)} (New York)<br>IP ${escapeHtml(d.ip ?? "unknown")}</p>
       <p>If this wasn't you, <a href="${SITE}/admin/security" style="color:#18140f">sign out that session and change your password</a>.</p>`,
    ),
    `New sign-in to your admin: ${device}, ${when} (New York), IP ${d.ip ?? "unknown"}.\nIf this wasn't you: ${SITE}/admin/security`,
  );
}

export async function sendPasswordChangedEmail(to: string) {
  await send(
    to,
    "Your admin password was changed",
    wrap(
      `<p>The password for the mannydevelops.com admin was just changed, and every other session was signed out.</p>
       <p>If this wasn't you, reset it right away from the sign-in page and check Security for passkeys or apps you don't recognise.</p>`,
    ),
    "Your admin password was changed and other sessions were signed out. If this wasn't you, reset it from the sign-in page.",
  );
}
