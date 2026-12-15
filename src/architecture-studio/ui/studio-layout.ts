import type { StudioNode } from "../domain/studio";
import type { DiagramShape } from "../ports/studio-workspace";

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

export function studioRoute(source: DiagramShape, target: DiagramShape, lane: number) {
  const xOverlap = source.x <= target.x + target.width && target.x <= source.x + source.width;
  const down = source.y + source.height <= target.y;
  const up = target.y + target.height <= source.y;
  const offset = (length: number) => Math.max(-length / 2 + 6, Math.min(length / 2 - 6, lane));
  if (xOverlap && (down || up)) {
    const x1 = source.x + source.width / 2 + offset(source.width);
    const x2 = target.x + target.width / 2 + offset(target.width);
    const from = down ? source.y + source.height : source.y;
    const to = down ? target.y : target.y + target.height;
    const midY = (from + to) / 2;
    return { path: `M${x1} ${from}V${midY}H${x2}V${to}`, labelX: (x1 + x2) / 2, labelY: midY - 13 };
  }
  if (xOverlap) {
    const from = source.x + source.width;
    const to = target.x + target.width;
    const y1 = source.y + source.height / 2 + offset(source.height);
    const y2 = target.y + target.height / 2 + offset(target.height);
    const outer = Math.max(from, to) + 32 + Math.abs(lane);
    return { path: `M${from} ${y1}H${outer}V${y2}H${to}`, labelX: outer, labelY: (y1 + y2) / 2 };
  }
  const forward = source.x + source.width / 2 <= target.x + target.width / 2;
  const from = forward ? source.x + source.width : source.x;
  const to = forward ? target.x : target.x + target.width;
  const y1 = source.y + source.height / 2 + offset(source.height);
  const y2 = target.y + target.height / 2 + offset(target.height);
  const midX = (from + to) / 2;
  if (y1 === y2) return { path: `M${from} ${y1}H${to}`, labelX: midX, labelY: y1 - 14 };
  return { path: `M${from} ${y1}H${midX}V${y2}H${to}`, labelX: midX, labelY: (y1 + y2) / 2 };
}
