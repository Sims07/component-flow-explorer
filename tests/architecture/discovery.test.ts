import { expect, it } from "vitest";
import { missingSuites } from "../../scripts/discovery.mjs";

it("identifies a missing suite rather than hiding it", () => {
  expect(missingSuites(["tests/a.test.ts", "tests/b.test.ts"], "tests/a.test.ts")).toEqual(["tests/b.test.ts"]);
  expect(missingSuites(["tests/a.test.ts"], "tests\\a.test.ts")).toEqual([]);
});
