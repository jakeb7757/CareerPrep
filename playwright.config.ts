import { defineConfig } from "@playwright/test";

const deployed = process.env.CAREERPREP_TEST_URL;
const preview = "http://127.0.0.1:4397" + (process.env.CAREERPREP_BASE || "/");

export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: { baseURL: deployed || preview },
  webServer: deployed
    ? undefined
    : {
        command:
          "npm run preview -- --host 127.0.0.1 --ignore-lock --port 4397",
        url: preview,
      },
});
