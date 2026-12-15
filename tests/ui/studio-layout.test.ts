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
