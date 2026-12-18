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

it("allows a pure shared search kernel without granting it access to UI or other contexts", () => {
  const shared = "src/shared/domain/text-search.ts";
  const controls = "src/shared/ui/design-system/controls.ts";
  const application = "src/flow-exploration/application/query.ts";
  const studio = "src/architecture-studio/ui/studio.ts";
  const files = {
    [shared]: "",
    [controls]: "",
    [application]: 'import { searchTerms } from "../../shared/domain/text-search";',
    [studio]: 'import { searchTerms } from "../../shared/domain/text-search";',
  };
  expect(validateArchitecture(files)).toEqual([]);
  expect(
    validateArchitecture({
      ...files,
      [shared]: 'import { action } from "../ui/design-system/controls";',
    }),
  ).toContainEqual("Forbidden dependency " + shared + " -> " + controls);
});
