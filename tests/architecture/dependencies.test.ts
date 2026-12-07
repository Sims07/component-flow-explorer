import { expect, it } from "vitest";
import { readSourceTree, validateArchitecture } from "../../scripts/architecture.mjs";

const domain = "src/flow-exploration/domain/model.ts";
const application = "src/flow-exploration/application/use-case.ts";

it("checks all actual source modules", () => {
  expect(validateArchitecture(readSourceTree())).toEqual([]);
});

it("allows application to import its domain and rejects the opposite, including type imports", () => {
  const valid = { [domain]: "", [application]: 'import type { Model } from "../domain/model";' };
  const invalid = { [domain]: 'type T = import("../application/use-case").T;', [application]: "" };
  expect(validateArchitecture(valid)).toEqual([]);
  expect(validateArchitecture(invalid)).toContainEqual(expect.stringContaining("Forbidden dependency"));
});

it("rejects external imports and dependency cycles", () => {
  const external = { [domain]: 'import "react";' };
  const cyclic = {
    [domain]: 'export * from "./other";',
    "src/flow-exploration/domain/other.ts": 'export * from "./model";',
  };
  expect(validateArchitecture(external)).toContainEqual(expect.stringContaining("External import"));
  expect(validateArchitecture(cyclic)).toContainEqual(expect.stringContaining("Dependency cycle"));
});

it("rejects unresolved and non-static imports", () => {
  const unresolved = { [domain]: 'import "./missing";' };
  const dynamic = { [domain]: "import(variable);" };
  expect(validateArchitecture(unresolved)).toContainEqual(expect.stringContaining("Unresolved import"));
  expect(validateArchitecture(dynamic)).toContainEqual(expect.stringContaining("Non-static import"));
});

it("rejects unknown layers and contexts even when they have no imports", () => {
  const unknown = { "src/flow-exploration/misc/file.ts": "", "src/other/domain/file.ts": "" };
  expect(validateArchitecture(unknown)).toEqual([
    "Unclassified source: src/flow-exploration/misc/file.ts",
    "Unclassified source: src/other/domain/file.ts",
  ]);
});
