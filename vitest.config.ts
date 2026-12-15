import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/main.ts", "src/**/*.stories.ts"],
      reporter: ["text", "json", "html", "lcov"],
      thresholds: {
        lines: 80,
        branches: 70,
        "src/flow-exploration/{domain,application}/**/*.ts": { lines: 90, branches: 85 },
        "src/architecture-studio/domain/**/*.ts": { lines: 90, branches: 85 },
      },
    },
  },
});
