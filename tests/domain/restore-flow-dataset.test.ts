import { describe, expect, it } from "vitest";
import { fitsFlowSnapshot, importMatrix, restoreFlowDataset } from "../../src/flow-exploration/domain/flow-import";

const { graph, ...snapshot } = importMatrix([
  ["Nom", "Appelant", "Appelé"],
  ["Chaîne 1", "A", "B"],
  ["Flux ignoré", "A", ""],
  ["Chaîne 2", "B", "C"],
]);

describe("normalized import snapshots", () => {
  it("restores recognized rows, skipped-line count and directed flows without storing the graph", () => {
    expect(snapshot.rows.map(({ id }) => id)).toEqual(["flow-2", "flow-4"]);
    expect(snapshot.skipped).toBe(1);
    expect(restoreFlowDataset(snapshot)).toEqual({ graph, ...snapshot });
  });

  it.each([
    null,
    { ...snapshot, matched: 20 },
    { ...snapshot, skipped: -1 },
    { ...snapshot, missing: ["Autre champ"] },
    { ...snapshot, rows: [] },
    { ...snapshot, rows: [null] },
    { ...snapshot, rows: [{ id: "invalide", values: [] }] },
    { ...snapshot, rows: [snapshot.rows[0], snapshot.rows[0]] },
    { ...snapshot, rows: [{ id: "flow-2", values: Array(25).fill(null) }] },
    { ...snapshot, rows: [{ id: "flow-2", values: Array(25).fill("") }] },
  ])("rejects malformed or inconsistent stored content (%#)", (value) => {
    expect(restoreFlowDataset(value)).toBeNull();
  });
});

it("keeps over-limit imports usable without replacing the last storable snapshot", () => {
  expect(fitsFlowSnapshot(snapshot.rows)).toBe(true);
  expect(fitsFlowSnapshot(Array(1_000_001))).toBe(false);
  const large = "x".repeat(60_000_000);
  expect(fitsFlowSnapshot([{ id: "flow-2", values: [large, large] }])).toBe(false);
  const values = [...snapshot.rows[0]!.values];
  values[14] = large;
  values[15] = large;
  expect(restoreFlowDataset({ ...snapshot, rows: [{ id: "flow-2", values }] })).toBeNull();
});
