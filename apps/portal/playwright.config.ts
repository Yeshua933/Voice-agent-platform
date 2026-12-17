// Portal browser tests (I19). A second portal dev server runs on port 3310 against the test
// database (vap_test), which global-setup resets and seeds. Uses the installed Google Chrome
// (channel "chrome"), so no browser download is needed.
import { defineConfig } from "@playwright/test";

export const E2E_PORT = 3310;
export const FAKE_STRIPE_PORT = 3401;
export const E2E_PASSWORD = "e2e-only-password-1"; // test-only; seeded into vap_test by global-setup

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    channel: "chrome",
    headless: true,
    viewport: { width: 1400, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx vite dev --port ${E2E_PORT} --host 127.0.0.1 --strictPort`,
    url: `http://127.0.0.1:${E2E_PORT}/sign-in`,
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      POSTGRES_DB: "vap_test",
      PORTAL_URL: `http://127.0.0.1:${E2E_PORT}`,
      // Legacy deployments may still set this. It must never grant access.
      PLATFORM_ADMIN_EMAILS: "founder@platform.test,owner@demo.test",
      // Billing tests start a fake Stripe here (billing plan B14); nothing reaches Stripe.
      FAKE_STRIPE_URL: `http://127.0.0.1:${FAKE_STRIPE_PORT}`,
    },
  },
});
