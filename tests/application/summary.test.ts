import { expect, it } from "vitest";
import { buildGraph, demoSummary, summarize } from "../../src/flow-exploration/api";

it("counts unknown exchange types separately and never as asynchronous", () => {
  const a = { name: "Fictif", technicalName: "DEMO_A" };
  expect(summarize(buildGraph([{ id: "1", name: "x", caller: a, callee: a, exchange: "" }]))).toEqual({
    components: 1,
    flows: 1,
    synchronous: 0,
    asynchronous: 0,
    unknown: 1,
  });
  expect(demoSummary()).toEqual({ components: 2, flows: 2, synchronous: 1, asynchronous: 1, unknown: 0 });
});
