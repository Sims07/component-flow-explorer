import type { GraphScene, RenderNode } from "../ports/graph-renderer";

type Measure = (value: string, fontSize: number, weight: number) => number;
export interface FittedNodeLabel {
  readonly text: string;
  readonly size: number;
  readonly clipped: boolean;
}

function prefixLength(chars: readonly string[], fits: (value: string) => boolean): number {
  let left = 0;
  let right = Math.min(chars.length, 160);
  while (left < right) {
    const middle = Math.ceil((left + right) / 2);
    if (fits(chars.slice(0, middle).join(""))) left = middle;
    else right = middle - 1;
  }
  return left;
}

export function fitNodeLabel(
  node: RenderNode,
  layout: GraphScene["layout"],
  measure: Measure,
  card = false,
): FittedNodeLabel {
  const architecture = card || layout === "architecture";
  const preferred = architecture ? 13 : 10;
  const minimum = architecture ? 11 : 10;
  const weight = architecture ? 600 : 400;
  const kind = node.kind ?? "generic";
  // A small inset accounts for rasterizer rounding and the different node shapes.
  const width = card
    ? 105
    : kind === "database"
      ? 84
      : kind === "topic"
        ? 98
        : kind === "actor" || kind === "esb"
          ? 108
          : architecture && (kind === "front" || kind === "service" || kind === "generic")
            ? 120
            : 90;
  const text = node.label.trim().replace(/\s+/gu, " ");
  const chars = Array.from(text);
  let cropped = "";
  let splitWord: FittedNodeLabel | undefined;
  for (let size = preferred; size >= minimum; size--) {
    const fits = (value: string) => measure(value, size, weight) <= width;
    if (fits(text)) return { text, size, clipped: false };
    const count = prefixLength(chars, fits);
    let boundary = count;
    if (chars[count] !== " ") {
      while (boundary > 0 && !/[ \-_/]/u.test(chars[boundary - 1] ?? "")) boundary--;
    }
    // Prefer a natural separator, but split a long token if that fits both lines.
    for (const cut of new Set([boundary || count, count])) {
      const first = chars.slice(0, cut).join("").trimEnd();
      const rest = chars.slice(cut).join("").trimStart();
      if (!first || !fits(rest)) continue;
      const fitted = { text: first + "\n" + rest, size, clipped: false };
      if (cut === boundary) return fitted;
      splitWord ??= fitted;
    }
    const cut = boundary > count / 2 ? boundary : count;
    const first = chars.slice(0, cut).join("").trimEnd();
    const rest = Array.from(chars.slice(cut).join("").trimStart());
    const limit = prefixLength(rest, (value) => fits(value + "…"));
    cropped = [first, rest.slice(0, limit).join("").trimEnd() + "…"].filter(Boolean).join("\n");
  }
  return splitWord ?? { text: cropped, size: minimum, clipped: true };
}
