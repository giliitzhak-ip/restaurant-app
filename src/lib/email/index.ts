import "server-only";
import nodemailer from "nodemailer";
import { query, queryOne } from "../db";

export interface EmailProvider {
  id: string;
  isDemo: boolean;
  isConfigured(): boolean;
  send(msg: { to: string; subject: string; text: string }): Promise<void>;
}

const demoEmail: EmailProvider = {
  id: "demo",
  isDemo: true,
  isConfigured: () => true,
  async send() {
    /* במצב הדגמה המייל נשמר ביומן בלבד ונראה בפאנל הניהול */
  },
};

const smtpEmail: EmailProvider = {
  id: "smtp",
  isDemo: false,
  isConfigured: () => Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM),
  async send({ to, subject, text }) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
    await transport.sendMail({ from: process.env.EMAIL_FROM, to, subject, text });
  },
};

export function getEmailProvider(id = process.env.EMAIL_PROVIDER || "demo"): EmailProvider {
  return id === "smtp" ? smtpEmail : demoEmail;
}

/**
 * שליחת מייל תפעולי עם מפתח מניעת כפילות: אותו dedupeKey לא יישלח פעמיים.
 */
export async function sendEmailOnce(opts: { orderId: string | null; kind: string; dedupeKey: string; to: string; subject: string; text: string }) {
  const provider = getEmailProvider();
  const row = await queryOne<{ id: number }>(
    `INSERT INTO email_log(order_id, kind, dedupe_key, to_address, subject, body_text, provider)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [opts.orderId, opts.kind, opts.dedupeKey, opts.to, opts.subject, opts.text, provider.id],
  );
  if (!row) return { sent: false, duplicate: true };
  try {
    if (!provider.isConfigured()) throw new Error("ספק המייל אינו מוגדר");
    await provider.send({ to: opts.to, subject: opts.subject, text: opts.text });
    await query(`UPDATE email_log SET status = $2 WHERE id = $1`, [row.id, provider.isDemo ? "demo" : "sent"]);
    return { sent: true, duplicate: false };
  } catch (e) {
    await query(`UPDATE email_log SET status = 'failed', error = $2 WHERE id = $1`, [row.id, String((e as Error).message)]);
    return { sent: false, duplicate: false, error: (e as Error).message };
  }
}

/** שליחה חוזרת של מייל שנכשל */
export async function retryEmail(id: number) {
  const row = await queryOne<{ to_address: string; subject: string; body_text: string; status: string }>(
    `SELECT to_address, subject, body_text, status FROM email_log WHERE id = $1`,
    [id],
  );
  if (!row || row.status !== "failed") return;
  const provider = getEmailProvider();
  try {
    await provider.send({ to: row.to_address, subject: row.subject, text: row.body_text });
    await query(`UPDATE email_log SET status = $2, error = NULL, provider = $3 WHERE id = $1`, [id, provider.isDemo ? "demo" : "sent", provider.id]);
  } catch (e) {
    await query(`UPDATE email_log SET error = $2 WHERE id = $1`, [id, String((e as Error).message)]);
  }
}
