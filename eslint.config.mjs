import parser from "@typescript-eslint/parser";

export default [
  {
    files: ["**/*.ts", "**/*.mjs"],
    languageOptions: { parser, ecmaVersion: "latest", sourceType: "module" },
    rules: {
      eqeqeq: "error",
      "no-var": "error",
      "no-debugger": "error",
      "no-empty": "error",
      "no-throw-literal": "error",
      "no-restricted-syntax": ["error", { selector: "TSAnyKeyword", message: "Use a precise type or unknown." }],
    },
  },
  { ignores: ["dist/**", "coverage/**", "test-results/**", "playwright-report/**"] },
];
