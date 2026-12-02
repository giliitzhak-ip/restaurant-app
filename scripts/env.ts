// טעינת משתני סביבה לסקריפטים (מחוץ ל-Next.js)
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) {
    try {
      process.loadEnvFile(file);
    } catch {
      /* ignore */
    }
  }
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL אינו מוגדר (ראו .env.example)");
  process.exit(1);
}
