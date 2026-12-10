import { expect, it } from "vitest";
import { componentMapLabels } from "../../src/flow-exploration/ui/scene";

it("removes complete export prefixes only when at least three different components share them", () => {
  const names = [
    "DEMO_SI--Alpha",
    "DEMO_SI--Beta",
    "DEMO_SI--  Gamma",
    "OTHER--Delta",
    "OTHER--Epsilon",
    "COMMON-Front",
    "COMMON-API",
    "COMMON-BDD",
    "DEMO_SI---Other",
    "DEMO_SI--",
  ];
  const components = names.map((name, i) => ({ id: String(i), name, technicalName: "" }));
  expect([...componentMapLabels(components)]).toEqual([
    ["0", "Alpha"],
    ["1", "Beta"],
    ["2", "Gamma"],
  ]);
  expect(componentMapLabels(components.slice(0, 2)).size).toBe(0);
});

it("uses technical fallback labels but avoids collisions with full or shortened names", () => {
  const names = ["AA--Alpha", "AA--Beta", "AA--Gamma", "BB--Alpha", "BB--Delta", "BB--Epsilon", "Beta"];
  const components = names.map((technicalName, i) => ({ id: String(i), name: "", technicalName }));
  expect([...componentMapLabels(components)]).toEqual([
    ["2", "Gamma"],
    ["4", "Delta"],
    ["5", "Epsilon"],
  ]);
});
