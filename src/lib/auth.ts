import "server-only";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { query, queryOne } from "./db";
import { appUrl } from "./config";

export const ADMIN_COOKIE = "sm_admin";
const SESSION_HOURS = 12;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

let dummyHash: string | undefined;
const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export type Admin = { id: number; email: string; name: string };

export async function login(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const generic = "דוא״ל או סיסמה שגויים";
  const user = await queryOne<{ id: number; password_hash: string; active: boolean; locked_until: string | null; failed_logins: number }>(
    `SELECT id, password_hash, active, locked_until, failed_logins FROM admin_users WHERE email = lower($1)`,
    [email.trim()],
  );
  if (!user || !user.active) {
    dummyHash ??= await bcrypt.hash("timing-equalizer", 12);
    await bcrypt.compare(password, dummyHash); // זמן תגובה אחיד גם למשתמש שאינו קיים
    return { ok: false, error: generic };
  }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return { ok: false, error: "החשבון ננעל זמנית עקב ניסיונות כושלים. נסו שוב בעוד מספר דקות." };
  }
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    await query(
      `UPDATE admin_users SET failed_logins = failed_logins + 1,
         locked_until = CASE WHEN failed_logins + 1 >= $2 THEN now() + ($3 || ' minutes')::interval ELSE locked_until END
       WHERE id = $1`,
      [user.id, MAX_FAILED, String(LOCK_MINUTES)],
    );
    return { ok: false, error: generic };
  }
  const token = crypto.randomBytes(32).toString("base64url");
  const ua = (await headers()).get("user-agent") ?? "";
  await query(`UPDATE admin_users SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id = $1`, [user.id]);
  await query(`DELETE FROM admin_sessions WHERE expires_at < now()`);
  await query(
    `INSERT INTO admin_sessions(token_hash, admin_id, expires_at, user_agent) VALUES ($1,$2, now() + ($3 || ' hours')::interval, $4)`,
    [hashToken(token), user.id, String(SESSION_HOURS), ua.slice(0, 300)],
  );
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl().startsWith("https://"),
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (token) await query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [hashToken(token)]);
  jar.delete(ADMIN_COOKIE);
}

export async function currentAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  return queryOne<Admin>(
    `SELECT a.id, a.email, a.name FROM admin_sessions s JOIN admin_users a ON a.id = s.admin_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND a.active`,
    [hashToken(token)],
  );
}

/** חובה בכל דף ובכל פעולת שרת של הניהול */
export async function requireAdmin(): Promise<Admin> {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  return a;
}
