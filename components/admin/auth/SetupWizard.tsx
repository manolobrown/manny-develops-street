"use client";

import { useState } from "react";
import { renderSVG } from "uqr";
import { authClient } from "@/lib/auth-client";
import { btn, input, label } from "../ui";
import { BackupCodes } from "./BackupCodes";

type Step = "choose" | "passkey" | "passkey-confirm" | "totp-password" | "totp-scan" | "codes" | "done";

const STEPS = ["Choose", "Set up", "Save codes"];

/** "otpauth://totp/…?secret=ABC…" → "ABCD EFGH …", for typing in by hand. */
const secretOf = (uri: string) =>
  (new URL(uri).searchParams.get("secret") ?? "").replace(/(.{4})/g, "$1 ").trim();

/**
 * Adds a second factor, like Postman's 3-step setup: choose, set up, save
 * backup codes. Passkeys are recommended (phishing-resistant); the
 * authenticator app also brings backup codes and email codes.
 */
export function SetupWizard({ required, initial }: { required: boolean; initial?: "passkey" | "totp" }) {
  const [step, setStep] = useState<Step>(initial === "totp" ? "totp-password" : initial === "passkey" ? "passkey" : "choose");
  const [password, setPassword] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [uri, setUri] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const stepIndex = step === "choose" ? 0 : step === "codes" || step === "done" ? 2 : 1;
  const finish = () => (window.location.href = "/admin");

  const run = async (work: () => Promise<string | null>) => {
    setPending(true);
    setError(null);
    const problem = await work().catch((e: unknown) => (e instanceof Error ? e.message : "Something went wrong."));
    if (problem) setError(problem);
    setPending(false);
  };

  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="m-0 font-serif text-[36px] leading-none font-normal">Set up a second factor</h1>
      <p className="mt-4 text-[15px] text-ink-2">
        {required
          ? "The admin needs a second step at sign-in, so a stolen password alone can’t get in. This takes a minute."
          : "Add another way to prove it’s you at sign-in."}
      </p>

      <ol className="m-0 mt-8 mb-10 flex list-none gap-4 border-b border-line-hair p-0">
        {STEPS.map((s, i) => (
          <li
            key={s}
            className={`-mb-px border-b-2 pb-2.5 ${label} ${i === stepIndex ? "border-ink text-ink" : i < stepIndex ? "border-transparent text-ink-2" : "border-transparent text-ink-3"}`}
          >
            {i < stepIndex ? "✓ " : `${i + 1}. `}
            {s}
          </li>
        ))}
      </ol>

      {step === "choose" && (
        <div className="space-y-3">
          {(
            [
              ["passkey", "Passkey", "Recommended", "Face ID, Touch ID, Windows Hello or a security key. Nothing to type, and it can’t be phished."],
              ["totp-password", "Authenticator app", null, "6-digit codes from 1Password, Google Authenticator, Authy… Comes with backup codes, and email codes as a fallback."],
            ] as const
          ).map(([next, title, tag, body]) => (
            <button
              key={next}
              type="button"
              onClick={() => setStep(next)}
              className="block w-full border border-line-soft p-5 text-left transition-colors hover:border-ink"
            >
              <span className="flex items-center gap-2 text-[17px]">
                {title}
                {tag && <span className={`${label} bg-dark px-1.5 py-px text-[10px] text-dark-fg`}>{tag}</span>}
              </span>
              <span className="mt-1 block text-[14px] text-ink-3">{body}</span>
            </button>
          ))}
        </div>
      )}

      {step === "passkey" && (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const result = await authClient.passkey.addPasskey({ name: deviceName.trim() || "Passkey" });
              if (result?.error) return result.error.message || "The passkey wasn’t saved. Try again.";
              setStep("passkey-confirm");
              return null;
            });
          }}
        >
          <label className="block">
            <span className={`${label} text-ink-2`}>Name this passkey</span>
            <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} placeholder="MacBook, iPhone, YubiKey…" className={`${input} mt-1.5`} maxLength={60} autoFocus />
          </label>
          <p className="m-0 text-[14px] text-ink-3">Your browser will ask to create a passkey for mannydevelops.com.</p>
          {error && <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className={btn("primary")} disabled={pending}>
              {pending ? "Waiting for your device…" : "Create passkey"}
            </button>
            <button type="button" className={btn("ghost")} onClick={() => setStep("choose")}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === "passkey-confirm" && (
        <div className="space-y-5">
          <p className="m-0 text-[15px] text-ink-2">Passkey saved. Now sign in with it once, to confirm it works.</p>
          {error && <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">{error}</p>}
          <button
            type="button"
            className={btn("primary")}
            disabled={pending}
            onClick={() =>
              run(async () => {
                const result = await authClient.signIn.passkey();
                if (!result?.data) return result?.error?.message || "That didn’t work. Try again.";
                setStep("done");
                return null;
              })
            }
          >
            Sign in with the passkey
          </button>
        </div>
      )}

      {step === "totp-password" && (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { data, error } = await authClient.twoFactor.enable({ password, method: "totp" });
              if (error || !data) return error?.status === 400 || error?.status === 401 ? "That password isn’t right." : error?.message || "Couldn’t start setup.";
              if (data.method !== "totp") return "Couldn’t start authenticator setup.";
              setUri(data.totpURI);
              setCodes(data.backupCodes);
              setPassword("");
              setStep("totp-scan");
              return null;
            });
          }}
        >
          <label className="block">
            <span className={`${label} text-ink-2`}>Confirm your password</span>
            <input type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} mt-1.5`} />
          </label>
          {error && <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className={btn("primary")} disabled={pending}>
              Continue
            </button>
            <button type="button" className={btn("ghost")} onClick={() => setStep("choose")}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === "totp-scan" && uri && (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const { error } = await authClient.twoFactor.verifyTotp({ code });
              if (error) return "That code didn’t match. Check the time on your phone, then try the next code.";
              setStep("codes");
              return null;
            });
          }}
        >
          <p className="m-0 text-[15px] text-ink-2">Scan this with your authenticator app, then enter the 6-digit code it shows.</p>
          <div className="flex flex-wrap items-start gap-6">
            {/* uqr renders the otpauth:// link locally; nothing leaves the browser. */}
            <div className="size-44 bg-white p-2" dangerouslySetInnerHTML={{ __html: renderSVG(uri, { border: 1 }) }} />
            <div className="min-w-0 flex-1">
              <p className={`m-0 ${label} text-ink-3`}>Can’t scan? Enter this key</p>
              <p className="m-0 mt-2 font-mono text-[14px] break-all text-ink select-all">{secretOf(uri)}</p>
            </div>
          </div>
          <label className="block">
            <span className={`${label} text-ink-2`}>Code from the app</span>
            <input
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${input} mt-1.5 max-w-48 text-center font-mono text-[22px] tracking-[0.4em]`}
            />
          </label>
          {error && <p role="alert" className="m-0 border-l-2 border-accent pl-3 text-[14px]">{error}</p>}
          <button type="submit" className={btn("primary")} disabled={pending || code.length !== 6}>
            {pending ? "Checking…" : "Turn on"}
          </button>
        </form>
      )}

      {step === "codes" && <BackupCodes codes={codes} onDone={() => setStep("done")} doneLabel="Continue" />}

      {step === "done" && (
        <div className="space-y-5">
          <p className="m-0 text-[17px]">You’re set. Sign-ins now need your second factor.</p>
          <button type="button" className={btn("primary")} onClick={finish}>
            Open the admin
          </button>
        </div>
      )}
    </div>
  );
}
