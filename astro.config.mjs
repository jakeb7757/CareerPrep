import { defineConfig } from "astro/config";
export default defineConfig({
  site: process.env.CAREERPREP_SITE,
  base: process.env.CAREERPREP_BASE || "/",
  output: "static",
  devToolbar: { enabled: false },
});
