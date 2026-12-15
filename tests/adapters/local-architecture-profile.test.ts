// @vitest-environment jsdom
import { defaultArchitectureGrid } from "../../src/flow-exploration/domain/architecture-rules";
import { expect, it } from "vitest";
import { createLocalArchitectureProfile } from "../../src/flow-exploration/adapters/local-architecture-profile";

it("persists rules by app path, independently of other PWA data", () => {
  localStorage.clear();
  const app = () => createLocalArchitectureProfile(() => localStorage, "/component-flow-explorer/");
  const other = createLocalArchitectureProfile(() => localStorage, "/other-app/");
  const rule = { text: "Batch", row: 4, column: "batch" } as const;
  expect(app().load().rules).toEqual([]);
  localStorage.setItem(
    "component-flow-explorer:/component-flow-explorer/:architecture-rules:v1",
    JSON.stringify([rule]),
  );
  expect(app().load()).toEqual({ ...defaultArchitectureGrid, rules: [rule] });
  const extended = {
    ...defaultArchitectureGrid,
    columns: [{ id: "custom-1", label: "Archives froides" } as const, ...defaultArchitectureGrid.columns],
    rules: [{ ...rule, column: "custom-1" } as const],
  };
  app().save(extended);
  expect(app().load()).toEqual(extended);
  expect(other.load().rules).toEqual([]);
  app().save({ ...defaultArchitectureGrid, rules: [] });
  expect(app().load().rules).toEqual([]);
});
