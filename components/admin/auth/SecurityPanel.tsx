"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { revokeSessionById } from "@/app/admin/(console)/security/actions";
import { authClient } from "@/lib/auth-client";
import { Badge } from "../bits";
import { btn, input, label, when } from "../ui";
import { BackupCodes } from "./BackupCodes";

export type SessionRow = { id: string; current: boolean; device: string; ip: string | null; createdAt: string; updatedAt: string };
export type PasskeyRow = { id: string; name: string | null; createdAt: string | null; deviceType: string };

type Props = {
  email: string;
  twoFactorEnabled: boolean;
  mfaRequired: boolean;
  passkeys: PasskeyRow[];
  sessions: SessionRow[];
};

/** A labelled row: what it is on the left, its controls on the right (Mistral / Postman pattern). */
function Row({ title, status, children, body }: { title: string; status?: React.ReactNode; body?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line-hair py-5">
      <div className="max-w-md min-w-0">
        <p className="m-0 flex items-center gap-2 text-[16px]">
          {title} {status}
        </p>
        {body && <div className="mt-1 text-[14px] text-ink-3">{body}</div>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Asks for the password inline before a sensitive change. */
function PasswordPrompt({ action, onSubmit, onCancel }: { action: string; onSubmit: (password: string) => void; onCancel: () => void }) {
  const [password, setPassword] = useState("");
  return (
    <form
      className="mt-3 flex w-full flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(password);
      }}
    >
      <input
        type="password"
        required
        autoFocus
        autoComplete="current-password"
        placeholder="Your password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={`${input} max-w-xs`}
        aria-label="Confirm your password"
      />
      <button type="submit" className={btn("primary")}>
        {action}
      </button>
      <button type="button" className={btn("ghost")} onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}

export function SecurityPanel({ email, twoFactorEnabled, mfaRequired, passkeys, sessions }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [prompt, setPrompt] = useState<null | "disable-2fa" | "new-codes">(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "", open: false });
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const factors = passkeys.length + (twoFactorEnabled ? 1 : 0);
  const act = (work: () => Promise<{ error?: { message?: string; status?: number } | null } | undefined | null>, done: string) =>
    start(async () => {
      const r = await work();
      if (r?.error) setMessage({ text: r.error.message || "That didn’t work.", error: true });
      else {
        setMessage({ text: done });
        router.refresh();
      }
    });

  return (
    <div className="max-w-3xl">
      {message && (
        <p role="status" className={`mb-6 border-l-2 px-4 py-2 text-[14px] ${message.error ? "border-accent" : "border-ink text-ink-2"}`}>
          {message.text}
        </p>
      )}

      <h2 className={`m-0 ${label} font-normal text-ink-2`}>Sign-in</h2>
      <Row title="Email" body={email} />
      <Row title="Password" body="At least 12 characters. Changing it signs out every other session.">
        {!pw.open && (
          <button type="button" className={btn("quiet")} onClick={() => setPw({ ...pw, open: true })}>
            Change password
          </button>
        )}
        {pw.open && (
          <form
            className="flex w-full flex-col gap-2 sm:w-80"
            onSubmit={(e) => {
              e.preventDefault();
              if (pw.next !== pw.confirm) return setMessage({ text: "The new passwords don’t match.", error: true });
              act(
                () => authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true }),
                "Password changed. Other sessions were signed out.",
              );
              setPw({ current: "", next: "", confirm: "", open: false });
            }}
          >
            <input type="password" required autoComplete="current-password" placeholder="Current password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className={input} />
            <input type="password" required minLength={12} autoComplete="new-password" placeholder="New password (12+ characters)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={input} />
            <input type="password" required autoComplete="new-password" placeholder="New password again" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className={input} />
            <div className="flex gap-2">
              <button type="submit" className={btn("primary")} disabled={pending}>
                Change password
              </button>
              <button type="button" className={btn("ghost")} onClick={() => setPw({ current: "", next: "", confirm: "", open: false })}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Row>

      <h2 className={`m-0 mt-12 ${label} font-normal text-ink-2`}>Second factor</h2>
      <Row
        title="Passkeys"
        status={passkeys.length ? <Badge tone="strong">{passkeys.length} saved</Badge> : <Badge>None</Badge>}
        body="Sign in with Face ID, Touch ID, Windows Hello or a security key. Can’t be phished."
      >
        <Link href="/admin/security/setup?method=passkey" className={btn("quiet")}>
          Add a passkey
        </Link>
      </Row>
      {passkeys.length > 0 && (
        <ul className="m-0 list-none border-b border-line-hair p-0 pl-4">
          {passkeys.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px]">
              {renaming?.id === p.id ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => authClient.passkey.updatePasskey({ id: p.id, name: renaming.name.trim() || "Passkey" }), "Passkey renamed.");
                    setRenaming(null);
                  }}
                >
                  <input autoFocus value={renaming.name} onChange={(e) => setRenaming({ id: p.id, name: e.target.value })} className={`${input} py-1 text-[14px]`} maxLength={60} />
                  <button type="submit" className={btn("quiet")}>
                    Save
                  </button>
                </form>
              ) : (
                <span>
                  {p.name || "Passkey"}
                  <span className={`ml-3 ${label} text-ink-3`}>
                    {p.deviceType === "multiDevice" ? "Synced" : "This device only"}
                    {p.createdAt ? ` · added ${when(p.createdAt)}` : ""}
                  </span>
                </span>
              )}
              <span className="flex gap-1">
                <button type="button" className={btn("ghost")} onClick={() => setRenaming({ id: p.id, name: p.name ?? "" })}>
                  Rename
                </button>
                <button
                  type="button"
                  className={btn("ghost", "hover:text-accent")}
                  disabled={pending || (mfaRequired && factors <= 1)}
                  title={mfaRequired && factors <= 1 ? "Add another second factor before removing your last one." : undefined}
                  onClick={() => {
                    if (window.confirm(`Remove the passkey “${p.name || "Passkey"}”? It won’t be able to sign in any more.`)) {
                      act(() => authClient.passkey.deletePasskey({ id: p.id }), "Passkey removed.");
                    }
                  }}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <Row
        title="Authenticator app"
        status={twoFactorEnabled ? <Badge tone="strong">On</Badge> : <Badge>Off</Badge>}
        body={
          twoFactorEnabled
            ? "Password sign-ins ask for a 6-digit code. You can also get the code by email, or use a backup code."
            : "6-digit codes from 1Password, Google Authenticator, Authy… Comes with backup codes and email codes."
        }
      >
        {twoFactorEnabled ? (
          <button
            type="button"
            className={btn("ghost", "hover:text-accent")}
            disabled={pending || (mfaRequired && factors <= 1)}
            title={mfaRequired && factors <= 1 ? "Add a passkey before turning this off." : undefined}
            onClick={() => setPrompt("disable-2fa")}
          >
            Turn off
          </button>
        ) : (
          <Link href="/admin/security/setup?method=totp" className={btn("quiet")}>
            Set up
          </Link>
        )}
        {prompt === "disable-2fa" && (
          <PasswordPrompt
            action="Turn off"
            onCancel={() => setPrompt(null)}
            onSubmit={(password) => {
              setPrompt(null);
              act(() => authClient.twoFactor.disable({ password }), "Authenticator app turned off. Its backup codes no longer work.");
            }}
          />
        )}
      </Row>

      {twoFactorEnabled && (
        <Row title="Backup codes" body="One-time codes for when you can’t use your phone or passkey. Making new ones cancels the old set.">
          {!codes && (
            <button type="button" className={btn("quiet")} onClick={() => setPrompt("new-codes")}>
              Make new codes
            </button>
          )}
          {prompt === "new-codes" && (
            <PasswordPrompt
              action="Make new codes"
              onCancel={() => setPrompt(null)}
              onSubmit={(password) => {
                setPrompt(null);
                start(async () => {
                  const { data, error } = await authClient.twoFactor.generateBackupCodes({ password });
                  if (error || !data) setMessage({ text: error?.message || "Couldn’t make new codes.", error: true });
                  else setCodes(data.backupCodes);
                });
              }}
            />
          )}
          {codes && (
            <div className="w-full">
              <BackupCodes codes={codes} onDone={() => setCodes(null)} />
            </div>
          )}
        </Row>
      )}

      <div className="mt-12 flex items-baseline justify-between">
        <h2 className={`m-0 ${label} font-normal text-ink-2`}>Signed-in browsers</h2>
        {sessions.length > 1 && (
          <button
            type="button"
            className={btn("ghost")}
            disabled={pending}
            onClick={() => act(() => authClient.revokeOtherSessions(), "Every other browser was signed out.")}
          >
            Sign out everywhere else
          </button>
        )}
      </div>
      <ul className="m-0 mt-2 list-none p-0">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line-hair py-4">
            <div>
              <p className="m-0 flex items-center gap-2 text-[15px]">
                {s.device} {s.current && <Badge tone="strong">This browser</Badge>}
              </p>
              <p className={`m-0 mt-1 ${label} text-ink-3`}>
                {s.ip ?? "Unknown IP"} · signed in {when(s.createdAt)} · last active {when(s.updatedAt)}
              </p>
            </div>
            {!s.current && (
              <button
                type="button"
                className={btn("ghost", "hover:text-accent")}
                disabled={pending}
                onClick={() => act(() => revokeSessionById(s.id), "That browser was signed out.")}
              >
                Sign out
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
