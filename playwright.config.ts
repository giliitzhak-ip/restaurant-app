import { defineConfig, devices } from "@playwright/test";

/**
 * בדיקות מקצה לקצה מול מסד נתונים נפרד (smartmabat_test) ושרת על פורט 3100.
 * לפני ההרצה: npm run build. ההגדרות הגלובליות טוענות מחדש את קטלוג ההדגמה.
 */
const PORT = 3100;
export const TEST_DB = process.env.TEST_DATABASE_URL || "postgres://smartmabat:smartmabat@localhost:5432/smartmabat_test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, locale: "he-IL", trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "iphone", use: { ...devices["iPhone 13"], browserName: "chromium" }, testIgnore: /backend\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/icon.svg`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: TEST_DB,
      APP_URL: `http://localhost:${PORT}`,
      STORE_MODE: "demo",
      PAYMENT_PROVIDER: "demo",
      DEMO_PAYMENT_WEBHOOK_SECRET: "e2e-secret",
      INVOICE_PROVIDER: "demo",
      SHIPPING_PROVIDER: "demo",
      EMAIL_PROVIDER: "demo",
      CRON_SECRET: "e2e-cron",
    },
  },
});
