import type { StudioPoint } from "../ports/studio-workspace";

/** Converts the existing M/L/H/V paths to points without altering their geometry. */
export function pathPoints(path: string): StudioPoint[] {
  let x = 0,
    y = 0;
  const points = [...path.matchAll(/([MLHV])([^MLHV]+)/g)]
    .map(([, command, values]) => {
      const numbers = values!.trim().split(/\s+/).map(Number);
      if (command === "H") x = numbers[0]!;
      else if (command === "V") y = numbers[0]!;
      else [x, y] = [numbers[0]!, numbers[1]!];
      return { x, y };
    })
    .filter((p, i, list) => !i || p.x !== list[i - 1]!.x || p.y !== list[i - 1]!.y);
  return points.filter((p, i) => {
    const a = points[i - 1],
      b = points[i + 1];
    return (
      !a ||
      !b ||
      !(
        (a.x === p.x && p.x === b.x && (p.y - a.y) * (b.y - p.y) >= 0) ||
        (a.y === p.y && p.y === b.y && (p.x - a.x) * (b.x - p.x) >= 0)
      )
    );
  });
}

/** Insert an orthogonal detour while keeping both endpoints unchanged. */
export function moveSegment(points: readonly StudioPoint[], index: number, position: StudioPoint): StudioPoint[] {
  const a = points[index],
    b = points[index + 1];
  if (!a || !b) return [...points];
  const horizontal = a.y === b.y;
  const p = horizontal ? { x: a.x, y: position.y } : { x: position.x, y: a.y };
  const q = horizontal ? { x: b.x, y: position.y } : { x: position.x, y: b.y };
  // Keep the first/last approach; interior segments replace adjacent bends.
  const before = points[index - 1],
    after = points[index + 2];
  return [
    ...points.slice(0, index),
    ...(before && ((horizontal && before.x === a.x) || (!horizontal && before.y === a.y)) ? [] : [a]),
    p,
    q,
    ...(after && ((horizontal && after.x === b.x) || (!horizontal && after.y === b.y)) ? [] : [b]),
    ...points.slice(index + 2),
  ];
}

export function orthogonalPoints(points: readonly StudioPoint[]): StudioPoint[] {
  const result: StudioPoint[] = [];
  for (const point of points) {
    const previous = result.at(-1);
    if (previous && previous.x !== point.x && previous.y !== point.y) result.push({ x: point.x, y: previous.y });
    if (!previous || previous.x !== point.x || previous.y !== point.y) result.push(point);
  }
  return result;
}
