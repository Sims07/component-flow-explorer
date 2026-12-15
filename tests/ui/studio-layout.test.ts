import { expect, it } from "vitest";
import { studioRoute } from "../../src/architecture-studio/ui/studio-layout";
import type { DiagramShape } from "../../src/architecture-studio/ports/studio-workspace";

const source: DiagramShape = { id: "from", label: "Atlas", kind: "ssa", x: 40, y: 20, width: 200, height: 100 };
it("routes stacked cards through their bottom/top, not across the cards", () => {
  const lower = { ...source, id: "to", y: 240 };
  expect(studioRoute(source, lower, 0).path).toBe("M140 120V180H140V240");
  expect(studioRoute(lower, source, 0).path).toBe("M140 240V180H140V120");
});
it("routes overlapping cards around their outer edge", () => {
  const neighbor = { ...source, id: "to", x: 55, y: 85 };
  expect(studioRoute(source, neighbor, 0).path).toBe("M240 70H287V135H255");
});

it("shifts a stacked flow left and right while preserving endpoints and orthogonal routing", () => {
  const lower = { ...source, id: "to", y: 240 };
  const left = studioRoute(source, lower, 0, -30).points!;
  const right = studioRoute(source, lower, 0, 30).points!;
  expect(left[0]).toEqual(right[0]);
  expect(left.at(-1)).toEqual(right.at(-1));
  expect(left[2]?.x).toBe(110);
  expect(right[2]?.x).toBe(170);
  for (const [index, point] of left.entries()) {
    if (index) expect(point.x === left[index - 1]?.x || point.y === left[index - 1]?.y).toBe(true);
  }
});
