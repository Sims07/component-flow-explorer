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
  const forward = source.x + source.width / 2 <= target.x + target.width / 2;
  const from = forward ? source.x + source.width : source.x;
  const to = forward ? target.x : target.x + target.width;
  const clampOffset = (height: number) => Math.max(-height / 2 + 6, Math.min(height / 2 - 6, lane));
  const y1 = source.y + source.height / 2 + clampOffset(source.height);
  const y2 = target.y + target.height / 2 + clampOffset(target.height);
  const midX = (from + to) / 2;
  if (from === to) {
    const around = Math.max(8, from + (forward ? 28 : -28));
    return { path: `M${from} ${y1}H${around}V${y2}H${to}`, labelX: around, labelY: (y1 + y2) / 2 };
  }
  if (y1 === y2) return { path: `M${from} ${y1}H${to}`, labelX: midX, labelY: y1 - 14 };
  return { path: `M${from} ${y1}H${midX}V${y2}H${to}`, labelX: midX, labelY: (y1 + y2) / 2 };
}
