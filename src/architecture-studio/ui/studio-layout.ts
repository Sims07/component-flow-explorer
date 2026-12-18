import { pathPoints } from "./route-edit";
import { anchoredRoute } from "./anchors";
import type { StudioEdge, StudioNode } from "../domain/studio";
import type { DiagramShape, StudioPoint } from "../ports/studio-workspace";

/** Geometry is shared by the canvas and its editable export. */
export function studioShapes(node: StudioNode): DiagramShape[] {
  const { id, label, kind, x, y } = node;
  const base = { id, label, kind, x, y };
  if (node.kind !== "ssa") return [{ ...base, width: 222, height: node.kind === "note" ? 114 : 73 }];
  if (node.collapsed) return [{ ...base, width: 230, height: 98 }];
  let top = 72;
  const nested: DiagramShape[] = [];
  for (const [g, group] of node.groups.entries()) {
    const groupId = JSON.stringify([id, "co", g]);
    const height = 50 + Math.ceil(group.components.length / 2) * 70;
    nested.push({
      id: groupId,
      label: group.label,
      kind: "co",
      coLabel: group.label,
      x: x + 15,
      y: y + top,
      width: 350,
      height,
      parentId: id,
    });
    for (const [c, component] of group.components.entries()) {
      nested.push({
        id: JSON.stringify([id, "cl", g, c]),
        label: component,
        kind: "cl",
        coLabel: group.label,
        x: x + 29 + (c % 2) * 167,
        y: y + top + 40 + Math.floor(c / 2) * 70,
        width: 153,
        height: 58,
        parentId: groupId,
      });
    }
    top += height + 12;
  }
  return [{ ...base, width: 380, height: Math.max(130, top + 3) }, ...nested];
}

interface Route {
  readonly path: string;
  readonly labelX: number;
  readonly labelY: number;
  readonly points?: readonly StudioPoint[];
}

export function studioRoute(source: DiagramShape, target: DiagramShape, lane: number, offsetX = 0): Route {
  const xOverlap = source.x <= target.x + target.width && target.x <= source.x + source.width;
  const down = source.y + source.height <= target.y;
  const up = target.y + target.height <= source.y;
  const offset = (length: number) => Math.max(-length / 2 + 6, Math.min(length / 2 - 6, lane));
  const manual = (coordinates: readonly (readonly [number, number])[], labelX: number, labelY: number) => ({
    path: coordinates.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(""),
    labelX,
    labelY,
    points: coordinates.map(([x, y]): StudioPoint => ({ x, y })),
  });
  if (xOverlap && (down || up)) {
    const x1 = source.x + source.width / 2 + offset(source.width);
    const x2 = target.x + target.width / 2 + offset(target.width);
    const from = down ? source.y + source.height : source.y;
    const to = down ? target.y : target.y + target.height;
    const midY = (from + to) / 2;
    if (offsetX) {
      const x = Math.max(12, (x1 + x2) / 2 + offsetX);
      const a = from + (to - from) / 3;
      const b = from + ((to - from) * 2) / 3;
      return manual(
        [
          [x1, from],
          [x1, a],
          [x, a],
          [x, b],
          [x2, b],
          [x2, to],
        ],
        x,
        midY,
      );
    }
    return { path: `M${x1} ${from}V${midY}H${x2}V${to}`, labelX: (x1 + x2) / 2, labelY: midY - 13 };
  }
  if (xOverlap) {
    const from = source.x + source.width;
    const to = target.x + target.width;
    const y1 = source.y + source.height / 2 + offset(source.height);
    const y2 = target.y + target.height / 2 + offset(target.height);
    const outer = Math.max(from, to) + 32 + Math.abs(lane);
    if (offsetX) {
      const left = offsetX < 0;
      const x1 = left ? source.x : from;
      const x2 = left ? target.x : to;
      const x = left ? Math.max(6, Math.min(x1, x2) - 24 + offsetX) : outer + offsetX;
      return manual(
        [
          [x1, y1],
          [x, y1],
          [x, y2],
          [x2, y2],
        ],
        x,
        (y1 + y2) / 2,
      );
    }
    return { path: `M${from} ${y1}H${outer}V${y2}H${to}`, labelX: outer, labelY: (y1 + y2) / 2 };
  }
  const forward = source.x + source.width / 2 <= target.x + target.width / 2;
  const from = forward ? source.x + source.width : source.x;
  const to = forward ? target.x : target.x + target.width;
  const y1 = source.y + source.height / 2 + offset(source.height);
  const y2 = target.y + target.height / 2 + offset(target.height);
  const midX = (from + to) / 2;
  if (offsetX) {
    const edgeRoom = Math.min(12, Math.abs(to - from) / 4);
    const x = Math.min(Math.max(from, to) - edgeRoom, Math.max(Math.min(from, to) + edgeRoom, midX + offsetX));
    if (y1 === y2) {
      const y = Math.max(12, y1 - 24);
      const approach = to + (forward ? -edgeRoom : edgeRoom);
      return manual(
        [
          [from, y1],
          [x, y1],
          [x, y],
          [approach, y],
          [approach, y2],
          [to, y2],
        ],
        x,
        y - 10,
      );
    }
    return manual(
      [
        [from, y1],
        [x, y1],
        [x, y2],
        [to, y2],
      ],
      x,
      (y1 + y2) / 2,
    );
  }
  if (y1 === y2) return { path: `M${from} ${y1}H${to}`, labelX: midX, labelY: y1 - 14 };
  return { path: `M${from} ${y1}H${midX}V${y2}H${to}`, labelX: midX, labelY: (y1 + y2) / 2 };
}

export function routeFor(
  source: DiagramShape,
  target: DiagramShape,
  lane: number,
  edge: StudioEdge,
  shapes: readonly DiagramShape[],
): Route {
  let route =
    edge.start || edge.end || edge.waypoints?.length
      ? anchoredRoute(source, target, lane, edge, shapes)
      : studioRoute(source, target, lane, edge.offsetX);
  const points = route.points ?? pathPoints(route.path);
  const blocked = shapes.some(
    (box) =>
      box.id !== source.id &&
      box.id !== target.id &&
      !box.parentId &&
      points.slice(1).some((b, i) => {
        const a = points[i]!;
        return (
          Math.max(a.x, b.x) > box.x &&
          Math.min(a.x, b.x) < box.x + box.width &&
          Math.max(a.y, b.y) > box.y &&
          Math.min(a.y, b.y) < box.y + box.height
        );
      }),
  );
  if (blocked && !edge.waypoints?.length)
    route = anchoredRoute(
      source,
      target,
      lane,
      edge,
      shapes.filter((box) => !box.parentId),
    );
  return {
    ...route,
    labelX: route.labelX + (edge.labelOffset?.x ?? 0),
    labelY: route.labelY + (edge.labelOffset?.y ?? 0),
  };
}

export function studioRoutes(shapes: readonly DiagramShape[], edges: readonly StudioEdge[]) {
  const points = new Map(shapes.map((item) => [item.id, item]));
  const topLevel = shapes.filter((box) => !box.parentId);
  const families = new Map<string, StudioEdge[]>();
  for (const edge of edges) {
    const family = JSON.stringify([edge.source, edge.target].sort());
    const set = families.get(family) ?? [];
    set.push(edge);
    families.set(family, set);
  }
  return [...families.values()].flatMap((group) =>
    group.flatMap((edge, index) => {
      const source = points.get(edge.source);
      const target = points.get(edge.target);
      if (!source || !target) return [];
      const lane = (index - (group.length - 1) / 2) * Math.min(37, 68 / Math.max(1, group.length - 1));
      return [
        {
          edge,
          route: routeFor(source, target, lane, edge, topLevel),
          source,
          target,
          lane,
        },
      ];
    }),
  );
}
