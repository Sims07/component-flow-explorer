import { expect, it } from "vitest";
import { moveSegment, orthogonalPoints, pathPoints } from "../../src/architecture-studio/ui/route-edit";
import { routeFor } from "../../src/architecture-studio/ui/studio-layout";
import type { StudioEdge } from "../../src/architecture-studio/domain/studio";
import type { DiagramShape } from "../../src/architecture-studio/ports/studio-workspace";
it("preserves endpoints when moving either type of segment", () => {
  const points = pathPoints("M10 10H40V50L70 50");
  expect(points).toEqual([
    { x: 10, y: 10 },
    { x: 40, y: 10 },
    { x: 40, y: 50 },
    { x: 70, y: 50 },
  ]);
  for (const i of [0, 1, 2, 3]) {
    const result = moveSegment(points, i, { x: 25, y: 30 });
    expect(result[0]).toEqual(points[0]);
    expect(result.at(-1)).toEqual(points.at(-1));
    result.slice(1).forEach((p, j) => expect(p.x === result[j]!.x || p.y === result[j]!.y).toBe(true));
  }
  expect(
    orthogonalPoints([
      { x: 0, y: 0 },
      { x: 2, y: 3 },
      { x: 2, y: 3 },
    ]),
  ).toEqual([
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 3 },
  ]);
});
it("detours around a third card and keeps label movement independent", () => {
  const a: DiagramShape = { id: "a", label: "a", kind: "ssa", x: 40, y: 100, width: 100, height: 100 };
  const b = { ...a, id: "b", x: 500 };
  const obstacle = { ...a, id: "c", x: 250, y: 80, height: 140 };
  const edge: StudioEdge = { id: "f", source: "a", target: "b", label: "f", kind: "imported" };
  const route = routeFor(a, b, 0, edge, [a, b, obstacle]);
  expect(route.points).toBeDefined();
  for (let i = 1; i < route.points!.length; i++) {
    const p = route.points![i - 1]!,
      q = route.points![i]!;
    expect(
      Math.max(p.x, q.x) > 250 && Math.min(p.x, q.x) < 350 && Math.max(p.y, q.y) > 80 && Math.min(p.y, q.y) < 220,
    ).toBe(false);
  }
  const moved = routeFor(a, b, 0, { ...edge, labelOffset: { x: 20, y: 30 } }, [a, b, obstacle]);
  expect(moved.path).toBe(route.path);
  expect(moved.labelY).toBe(route.labelY + 30);
  const manual = routeFor(
    a,
    b,
    0,
    {
      ...edge,
      waypoints: [
        { x: 200, y: 40 },
        { x: 400, y: 40 },
      ],
    },
    [a, b, obstacle],
  );
  expect(manual.points).toContainEqual({ x: 200, y: 40 });
});
