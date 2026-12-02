import { execSync } from "node:child_process";
import { TEST_DB } from "../../playwright.config";

export default function globalSetup() {
  const env = { ...process.env, DATABASE_URL: TEST_DB };
  execSync("npx tsx scripts/migrate.ts", { env, stdio: "inherit" });
  execSync("npx tsx scripts/seed.ts --reset", { env, stdio: "inherit" });
  execSync("npx tsx scripts/create-admin.ts --email e2e@smartmabat.local --password E2E-Admin-Pass-2026", { env, stdio: "inherit" });
}
