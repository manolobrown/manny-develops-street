"use client";

import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";

/** The browser side of lib/auth.ts, for the admin sign-in and Security pages. */
export const authClient = createAuthClient({
  plugins: [
    twoFactorClient({
      // A password sign-in that needs a second factor continues on the verify page.
      onTwoFactorRedirect() {
        const next = new URLSearchParams(window.location.search).get("next");
        window.location.href = `/admin/login/verify${next ? `?next=${encodeURIComponent(next)}` : ""}`;
      },
    }),
    passkeyClient(),
  ],
});
