import { it, expect } from "vitest";
import { absolute, project, anchoredRoute } from "../../src/architecture-studio/ui/anchors";

it("keeps all four sides relative after resize and routes orthogonally", () => {
  const a = { id: "a", label: "Atlas", kind: "ssa" as const, x: 40, y: 40, width: 200, height: 100 };
  const b = { ...a, id: "b", x: 400, y: 65 };
  const sides = [
    { x: 0, y: 0.5 },
    { x: 1, y: 0.5 },
    { x: 0.5, y: 0 },
    { x: 0.5, y: 1 },
  ];
  for (const start of sides) {
    expect(project(a, absolute(a, start))).toEqual(start);
    for (const end of sides) {
      const source = { ...a, width: 250, height: 160 };
      const { points } = anchoredRoute(source, b, 0, {
        id: "flow",
        label: "Test",
        source: a.id,
        target: b.id,
        kind: "manual",
        start,
        end,
      });
      expect(points[0]).toEqual(absolute(source, start));
      expect(points.at(-1)).toEqual(absolute(b, end));
      points.slice(1).forEach((p, i) => expect(p.x === points[i]!.x || p.y === points[i]!.y).toBe(true));
    }
  }
});
