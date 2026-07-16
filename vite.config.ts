import { defineConfig } from "vitest/config";

export default defineConfig({
  root: ".",
  base: process.env.GITHUB_ACTIONS ? "/scrap-battlers/" : "/",
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
