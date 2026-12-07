import "server-only";
import { passkey } from "@better-auth/passkey";
import { Pool } from "@neondatabase/serverless";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { twoFactor } from "better-auth/plugins/two-factor";
import { passkeyRpId } from "@/lib/admin/auth-rules";
import { sendOtpEmail, sendPasswordChangedEmail, sendResetPasswordEmail, sendSignInAlert } from "@/lib/admin/auth-emails";
import { AUTH_TABLES, passkeySchema, SESSION_FIELDS, twoFactorSchema } from "@/lib/auth-schema";

/*
 * Admin sign-in (Better Auth). One owner account, created from the command
 * line (scripts/admin-user.mjs): there is no sign-up. Accounts, sessions,
 * passkeys and 2FA secrets live in the site's Neon database (migration 012).
 * Who may actually use the admin, and whether a second factor was proven, is
 * decided by lib/admin/auth.ts on every request.
 */

const baseURL = process.env.BETTER_AUTH_URL || undefined;
const isProduction = process.env.VERCEL_ENV === "production";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const auth = betterAuth({
  appName: "Manuel Peña admin",
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: new Pool({ connectionString: process.env.DATABASE_URL }),

  trustedOrigins: [
    "https://mannydevelops.com",
    "https://www.mannydevelops.com",
    ...(process.env.NODE_ENV === "development" ? ["http://localhost:3000"] : []),
  ],

  user: { modelName: AUTH_TABLES.user },
  account: { modelName: AUTH_TABLES.account },
  verification: { modelName: AUTH_TABLES.verification },
  session: {
    modelName: AUTH_TABLES.session,
    additionalFields: SESSION_FIELDS,
    expiresIn: 7 * DAY,
    updateAge: DAY,
    // Sensitive changes (password, 2FA, passkeys) want a sign-in from the last 15 minutes.
    freshAge: 15 * MINUTE,
    // No cookie cache: revoking a session takes effect on the very next request.
  },

  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 30 * MINUTE,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => sendResetPasswordEmail(user.email, url),
    onPasswordReset: async ({ user }) => sendPasswordChangedEmail(user.email),
  },

  rateLimit: {
    enabled: true,
    // In the database, so the limits hold across function instances.
    storage: "database",
    modelName: AUTH_TABLES.rateLimit,
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-otp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 },
      "/two-factor/send-otp": { window: 10 * MINUTE, max: 3 },
      "/request-password-reset": { window: HOUR, max: 3 },
      "/reset-password": { window: HOUR, max: 5 },
      "/passkey/verify-authentication": { window: 60, max: 10 },
    },
  },

  advanced: {
    cookiePrefix: "mp_admin",
    useSecureCookies: process.env.NODE_ENV === "production",
  },

  databaseHooks: {
    session: {
      create: {
        // Record which endpoint created the session (password, passkey, 2FA code…).
        before: async (session, ctx) => ({ data: { ...session, authMethod: ctx?.path ?? null } }),
        // Tell the owner about every sign-in on the live site.
        after: async (session, ctx) => {
          if (!isProduction) return;
          const user = await ctx?.context.internalAdapter.findUserById(session.userId);
          if (user) {
            await sendSignInAlert(user.email, {
              ip: session.ipAddress ?? null,
              userAgent: session.userAgent ?? null,
              at: new Date(session.createdAt),
            });
          }
        },
      },
    },
  },

  plugins: [
    twoFactor({
      issuer: "mannydevelops.com admin",
      schema: twoFactorSchema,
      otpOptions: {
        period: 5,
        sendOTP: async ({ user, otp }) => sendOtpEmail(user.email, otp),
      },
      backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: "encrypted" },
      accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 15 * MINUTE },
    }),
    passkey({
      rpID: passkeyRpId(baseURL),
      rpName: "mannydevelops.com admin",
      schema: passkeySchema,
    }),
    haveIBeenPwned({
      customPasswordCompromisedMessage: "That password has appeared in a data breach. Choose a different one.",
    }),
    nextCookies(), // keep last: sets cookies from server actions
  ],
});

export type AdminSession = typeof auth.$Infer.Session;
