import { expect, it } from "vitest";
import { readSourceTree, validateArchitecture } from "../../scripts/architecture.mjs";

const domain = "src/flow-exploration/domain/model.ts";
const application = "src/flow-exploration/application/use-case.ts";

it("checks all actual source modules", () => {
  expect(validateArchitecture(readSourceTree())).toEqual([]);
});

it("allows application to import its domain and rejects the opposite, including type imports", () => {
  expect(validateArchitecture({ [domain]: "", [application]: 'import type { Model } from "../domain/model";' })).toEqual(
    [],
  );
  expect(
    validateArchitecture({ [domain]: 'type T = import("../application/use-case").T;', [application]: "" }),
  ).toContainEqual(expect.stringContaining("Forbidden dependency"));
});

it("rejects external imports and dependency cycles", () => {
  expect(validateArchitecture({ [domain]: 'import "react";' })).toContainEqual(
    expect.stringContaining("External import"),
  );
  expect(
    validateArchitecture({
      [domain]: 'export * from "./other";',
      "src/flow-exploration/domain/other.ts": 'export * from "./model";',
    }),
  ).toContainEqual(expect.stringContaining("Dependency cycle"));
});

it("rejects unresolved and non-static imports", () => {
  expect(validateArchitecture({ [domain]: 'import "./missing";' })).toContainEqual(
    expect.stringContaining("Unresolved import"),
  );
  expect(validateArchitecture({ [domain]: "import(variable);" })).toContainEqual(
    expect.stringContaining("Non-static import"),
  );
});
