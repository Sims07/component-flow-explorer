import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/main.ts"],
      reporter: ["text", "json", "html", "lcov"],
      thresholds: {
        lines: 80,
        branches: 70,
        "src/flow-exploration/{domain,application}/**/*.ts": { lines: 90, branches: 85 },
      },
    },
  },
});
