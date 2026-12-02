import "./env";
import { Client } from "pg";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";

// שימוש: npm run admin:create -- --email you@example.com --name "שם" [--password ...]
// ללא --password תתבקשו להקליד סיסמה (מומלץ — לא נשמרת בהיסטוריית הטרמינל).
function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = (arg("email") || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const name = arg("name") || "מנהל החנות";
  let password = arg("password") || process.env.ADMIN_PASSWORD || "";
  if (!email) throw new Error("חסר --email");
  if (!password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question("סיסמה (12 תווים לפחות): ");
    rl.close();
  }
  if (password.length < 12) throw new Error("הסיסמה חייבת להכיל לפחות 12 תווים");
  const hash = await bcrypt.hash(password, 12);
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(
    `INSERT INTO admin_users(email, name, password_hash) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name,
       active = true, failed_logins = 0, locked_until = NULL`,
    [email, name, hash],
  );
  await client.end();
  console.log(`✓ מנהל ${email} נוצר/עודכן.`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
