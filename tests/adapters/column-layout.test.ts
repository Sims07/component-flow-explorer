import { expect, it } from "vitest";
import { columnLayout } from "../../src/flow-exploration/adapters/column-layout";

function place(ids: string[], links: string[]) {
  return columnLayout(
    ids.map((id) => ({ id, label: id, type: "Service" })),
    links.map((pair, i) => ({
      source: pair.charAt(0),
      target: pair.charAt(1),
      label: pair,
      id: String(i),
      exchange: "unknown",
      category: "unknown",
    })),
  );
}

it("keeps a cycle together, counts parallel successors once and places isolated nodes", () => {
  const { positions, lanes, height } = place(["a", "b", "c", "d", "e"], ["ab", "bc", "cb", "cd", "cd", "ee"]);
  expect(positions.size).toBe(5);
  expect(lanes).toHaveLength(3);
  expect(height).toBe(2);
  expect(positions.get("n:a")!.x).toBeLessThan(positions.get("n:b")!.x);
  expect(positions.get("n:b")!.x).toBe(positions.get("n:c")!.x);
  expect(positions.get("n:c")!.x).toBeLessThan(positions.get("n:d")!.x);
  expect(positions.get("n:c")!.y).not.toBe(positions.get("n:b")!.y);
});

it("aligns independent chains despite inverted input order", () => {
  const { positions } = place(["a", "b", "c", "d"], ["ad", "bc"]);
  expect(positions.get("n:a")!.y).toBe(positions.get("n:d")!.y);
  expect(positions.get("n:b")!.y).toBe(positions.get("n:c")!.y);
  expect(place([], []).height).toBe(0);
});
