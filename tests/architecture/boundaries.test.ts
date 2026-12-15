import { expect, it } from "vitest";
import { validateArchitecture } from "../../scripts/architecture.mjs";

it("protects the private model of Architecture Studio across contexts", () => {
  const view = "src/flow-exploration/ui/view.ts";
  const studio = "src/architecture-studio/domain/studio.ts";
  const shell = "src/shell/assemble.ts";
  const assembly = 'import type { Board } from "../architecture-studio/domain/studio";';
  expect(validateArchitecture({ [studio]: "", [shell]: assembly })).toEqual([]);
  expect(
    validateArchitecture({
      [studio]: "",
      [view]: 'import type { Board } from "../../architecture-studio/domain/studio";',
    }),
  ).toContainEqual(expect.stringContaining("Private cross-context dependency"));
});
