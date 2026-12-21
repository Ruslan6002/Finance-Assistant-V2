import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "ui.spec.ts",
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:4392/test/sub/",
    viewport: { width: 375, height: 812 },
  },
  globalSetup: "./server.ts",
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: { executablePath: process.env.CHROME_PATH },
      },
    },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
