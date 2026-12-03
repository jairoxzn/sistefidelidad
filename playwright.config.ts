import { config } from "dotenv";
import { defineConfig, devices } from "@playwright/test";
import { toTestUrl } from "./scripts/test-url";

config({ quiet: true });

const PORT = 3100;
// Las pruebas E2E usan la base _test, nunca la de desarrollo.
const env = {
  DATABASE_URL: toTestUrl(process.env.DATABASE_URL),
  DIRECT_URL: toTestUrl(process.env.DIRECT_URL),
  AUTH_SECRET: process.env.AUTH_SECRET!,
  AUTH_URL: `http://localhost:${PORT}`,
  APP_URL: `http://localhost:${PORT}`,
  EMAIL_SERVER_HOST: "",
  CRON_SECRET: "e2e-cron-secret",
};
Object.assign(process.env, env);

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 420_000,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    locale: "es-PE",
    actionTimeout: 30_000,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    env,
    timeout: 400_000,
    reuseExistingServer: false,
  },
});
