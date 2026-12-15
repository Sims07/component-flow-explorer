// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createLocalArchitectureProfile } from "../../src/flow-exploration/adapters/local-architecture-profile";

it("persists rules by app path, independently of other PWA data", () => {
  localStorage.clear();
  const app = () => createLocalArchitectureProfile(() => localStorage, "/component-flow-explorer/");
  const other = createLocalArchitectureProfile(() => localStorage, "/other-app/");
  const rule = { text: "Batch", row: 4, column: "batch" } as const;
  expect(app().load()).toEqual([]);
  app().save([rule]);
  expect(app().load()).toEqual([rule]);
  expect(other.load()).toEqual([]);
  app().save([]);
  expect(app().load()).toEqual([]);
});
