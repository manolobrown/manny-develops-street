"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { btn } from "../ui";

/** Ends this browser's session and returns to the sign-in page. */
export function SignOutButton({ label = "Sign out", className }: { label?: string; className?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      className={className ?? btn("quiet")}
      onClick={async () => {
        setPending(true);
        await authClient.signOut().catch(() => {});
        window.location.href = "/admin/login";
      }}
    >
      {pending ? "Signing out…" : label}
    </button>
  );
}
