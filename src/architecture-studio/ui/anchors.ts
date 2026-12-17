import { orthogonalPoints } from "./route-edit";
import type { Anchor, StudioEdge } from "../domain/studio";
import type { DiagramShape, StudioPoint } from "../ports/studio-workspace";

export function project(box: DiagramShape, position: StudioPoint): Anchor {
  const x = position.x - box.x,
    y = position.y - box.y;
  const dx = Math.min(x, box.width - x),
    dy = Math.min(y, box.height - y);
  const clamp = (n: number, size: number) => Math.max(9, Math.min(size - 9, n)) / size;
  return dx < dy
    ? { x: x < box.width / 2 ? 0 : 1, y: clamp(y, box.height) }
    : { x: clamp(x, box.width), y: y < box.height / 2 ? 0 : 1 };
}

export function ends(source: DiagramShape, target: DiagramShape, lane: number, edge: StudioEdge) {
  function facing(a: DiagramShape, b: DiagramShape) {
    const horizontal = a.x + a.width < b.x || b.x + b.width < a.x;
    const vertical = a.y + a.height <= b.y || b.y + b.height <= a.y;
    const shift = (size: number) => 0.5 + Math.max(6 - size / 2, Math.min(size / 2 - 6, lane)) / size;
    if (!horizontal && vertical) return { x: shift(a.width), y: a.y < b.y ? 1 : 0 };
    return { x: horizontal ? (a.x < b.x ? 1 : 0) : (edge.offsetX ?? 0) < 0 ? 0 : 1, y: shift(a.height) };
  }
  return { start: edge.start ?? facing(source, target), end: edge.end ?? facing(target, source) };
}

export function absolute(box: DiagramShape, p: Anchor) {
  return { x: box.x + p.x * box.width, y: box.y + p.y * box.height };
}

export function anchoredRoute(
  source: DiagramShape,
  target: DiagramShape,
  lane: number,
  edge: StudioEdge,
  obstacles: readonly DiagramShape[] = [],
) {
  const { start, end } = ends(source, target, lane, edge);
  const a = absolute(source, start),
    b = absolute(target, end);
  function stub(p: StudioPoint, anchor: Anchor) {
    const step = (v: number) => (v === 0 ? -18 : v === 1 ? 18 : 0);
    return { x: Math.max(3, p.x + step(anchor.x)), y: Math.max(3, p.y + step(anchor.y)) };
  }
  const u = stub(a, start),
    v = stub(b, end);
  const offset = edge.offsetX ?? 0;
  const mid = Math.max(6, (u.x + v.x) / 2 + offset);
  const viaX = (x: number) => [u, { x, y: u.y }, { x, y: v.y }, v];
  const viaY = (y: number) => [u, { x: u.x, y }, { x: v.x, y }, v];
  const boxes = [source, target, ...obstacles.filter((b) => b.id !== source.id && b.id !== target.id)];
  // Prefer short orthogonal paths that avoid both endpoint interiors.
  function cost(path: StudioPoint[]) {
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1]!,
        q = path[i]!;
      total += Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
      for (const r of boxes) {
        if (
          Math.max(p.x, q.x) > r.x &&
          Math.min(p.x, q.x) < r.x + r.width &&
          Math.max(p.y, q.y) > r.y &&
          Math.min(p.y, q.y) < r.y + r.height
        )
          total += 1e6;
      }
    }
    return total;
  }
  const candidates = [
    viaX(mid),
    viaY((u.y + v.y) / 2),
    viaX(Math.max(3, Math.min(source.x, target.x) - 18)),
    viaX(Math.max(source.x + source.width, target.x + target.width) + 18),
    viaY(Math.max(3, Math.min(source.y, target.y) - 18)),
    viaY(Math.max(source.y + source.height, target.y + target.height) + 18),
  ];
  if (obstacles.length) {
    const others = boxes
      .filter((b) => b.id !== source.id && b.id !== target.id)
      .sort((a, b) => Math.hypot(a.x - mid, a.y - (u.y + v.y) / 2) - Math.hypot(b.x - mid, b.y - (u.y + v.y) / 2))
      .slice(0, 16);
    for (const box of others) {
      candidates.push(
        viaX(Math.max(3, box.x - 20)),
        viaX(box.x + box.width + 20),
        viaY(Math.max(3, box.y - 20)),
        viaY(box.y + box.height + 20),
      );
    }
  }
  const inner = edge.waypoints?.length
    ? orthogonalPoints([u, ...edge.waypoints, v])
    : candidates.map((path) => ({ path, score: cost(path) })).sort((p, q) => p.score - q.score)[0]!.path;
  const points = [a, ...inner, b].filter((p, i, list) => !i || p.x !== list[i - 1]!.x || p.y !== list[i - 1]!.y);
  const l = inner[Math.floor((inner.length - 1) / 2)]!,
    r = inner[Math.ceil((inner.length - 1) / 2)]!;
  return {
    points,
    path: points.map(({ x, y }, i) => (i ? "L" : "M") + x + " " + y).join(""),
    labelX: Math.max(12, (l.x + r.x) / 2 + (l.y === r.y && l.x !== r.x ? offset : 0)),
    labelY: Math.max(12, (l.y + r.y) / 2 - (l.y === r.y ? 14 : 0)),
  };
}
