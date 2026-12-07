// Admin accounts, from the command line (the site has no sign-up).
//
//   npm run admin-user -- create <email>          new admin account (asks for the password)
//   npm run admin-user -- reset-password <email>  set a new password; signs out every session
//   npm run admin-user -- reset-mfa <email>       last resort if you lose every second factor:
//                                                 removes passkeys and the authenticator app,
//                                                 signs out every session
//   npm run admin-user -- list
//
// Reads DATABASE_URL from .env.local. Passwords are typed with hidden input,
// never passed as arguments, so they don't end up in shell history. An account
// can only open the admin if its email is also in ADMIN_EMAILS.
import { randomUUID } from "node:crypto";
import { stdin, stdout } from "node:process";
import { Pool } from "@neondatabase/serverless";
import { hashPassword } from "better-auth/crypto";

const [command, rawEmail] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) fail("DATABASE_URL is not set. Run through npm run admin-user, which loads .env.local.");
const pool = new Pool({ connectionString: url });

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Reads a line without echoing it. Handles typing, pasting and piped input. */
let pending = "";
function askHidden(prompt) {
  return new Promise((resolve) => {
    stdout.write(prompt);
    let value = "";
    const finish = (rest) => {
      pending = rest;
      stdin.setRawMode?.(false);
      stdin.pause();
      stdin.off("data", onData);
      stdout.write("\n");
      resolve(value);
    };
    const onData = (chunk) => {
      const text = pending + chunk;
      pending = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          // A Windows-style "\r\n" counts as one line end.
          return finish(text.slice(ch === "\r" && text[i + 1] === "\n" ? i + 2 : i + 1));
        }
        if (ch === "\u0003") {
          stdout.write("\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    // No keyboard and nothing piped in (e.g. run from a tool without a terminal):
    // say so instead of waiting forever.
    stdin.once("end", () => {
      if (pending || value) return;
      stdout.write("\n");
      fail("No input to read the password from. Run this in your own terminal window (Terminal, iTerm…), not through a tool's command prompt.");
    });
    stdin.setRawMode?.(true);
    stdin.setEncoding("utf8");
    stdin.on("data", onData);
    stdin.resume();
    // Input already read past the previous line (piped input): use it first.
    if (pending) onData("");
  });
}

async function askNewPassword() {
  const first = await askHidden("New password (12+ characters): ");
  if (first.length < 12) fail("Too short: use at least 12 characters.");
  if (first.length > 128) fail("Too long: 128 characters at most.");
  const again = await askHidden("Type it again: ");
  if (again !== first) fail("The two passwords don't match. Nothing changed.");
  return hashPassword(first);
}

async function userByEmail() {
  if (!email?.includes("@")) fail("Give the account's email, e.g. npm run admin-user -- reset-password you@example.com");
  const { rows } = await pool.query(`select id, email from auth_user where lower(email) = $1`, [email]);
  return rows[0] ?? null;
}

try {
  if (command === "create") {
    if (await userByEmail()) fail(`${email} already has an account. Use reset-password to change its password.`);
    const hash = await askNewPassword();
    const id = randomUUID();
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        `insert into auth_user (id, name, email, "emailVerified", "twoFactorEnabled", "createdAt", "updatedAt")
         values ($1, $2, $3, true, false, now(), now())`,
        [id, "Admin", email],
      );
      await client.query(
        `insert into auth_account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
         values ($1, $2, 'credential', $2, $3, now(), now())`,
        [randomUUID(), id, hash],
      );
      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      throw err;
    } finally {
      client.release();
    }
    console.log(`Created ${email}. Add it to ADMIN_EMAILS, then sign in at /admin/login.`);
  } else if (command === "reset-password") {
    const user = await userByEmail();
    if (!user) fail(`No account for ${email}.`);
    const hash = await askNewPassword();
    await pool.query(`update auth_account set password = $1, "updatedAt" = now() where "userId" = $2 and "providerId" = 'credential'`, [hash, user.id]);
    const { rowCount } = await pool.query(`delete from auth_session where "userId" = $1`, [user.id]);
    console.log(`Password changed for ${email}; ${rowCount} session(s) signed out. The second factor is unchanged.`);
  } else if (command === "reset-mfa") {
    const user = await userByEmail();
    if (!user) fail(`No account for ${email}.`);
    const client = await pool.connect();
    try {
      await client.query("begin");
      const passkeys = await client.query(`delete from auth_passkey where "userId" = $1`, [user.id]);
      await client.query(`delete from auth_two_factor where "userId" = $1`, [user.id]);
      await client.query(`update auth_user set "twoFactorEnabled" = false, "updatedAt" = now() where id = $1`, [user.id]);
      const sessions = await client.query(`delete from auth_session where "userId" = $1`, [user.id]);
      await client.query("commit");
      console.log(
        `Removed ${passkeys.rowCount} passkey(s) and the authenticator app for ${email}; ${sessions.rowCount} session(s) signed out.\n` +
          "Sign in with your password: you'll be asked to set up a second factor again.",
      );
    } catch (err) {
      await client.query("rollback");
      throw err;
    } finally {
      client.release();
    }
  } else if (command === "list") {
    const { rows } = await pool.query(`
      select u.email, u."twoFactorEnabled" as totp, u."createdAt",
        (select count(*)::int from auth_passkey p where p."userId" = u.id) as passkeys,
        (select count(*)::int from auth_session s where s."userId" = u.id and s."expiresAt" > now()) as sessions
      from auth_user u order by u."createdAt"`);
    if (!rows.length) console.log("No admin accounts yet. Create one with: npm run admin-user -- create you@example.com");
    for (const r of rows) {
      console.log(`${r.email}  authenticator ${r.totp ? "on" : "off"} · ${r.passkeys} passkey(s) · ${r.sessions} active session(s)`);
    }
  } else {
    fail("Usage: npm run admin-user -- create|reset-password|reset-mfa <email>  ·  npm run admin-user -- list");
  }
} finally {
  await pool.end();
}
