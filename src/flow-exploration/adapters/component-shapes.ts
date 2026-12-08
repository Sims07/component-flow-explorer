import type { StylesheetStyle } from "cytoscape";

// The same polygon rotated ninety degrees gives both cylinder orientations.
// The oval face is a static local overlay; the fill remains the node's color.
function cylinderPolygon(horizontal: boolean): string {
  return [0, 1]
    .flatMap((arc) =>
      Array.from({ length: 9 }, (_, i) => {
        const angle = ((i + arc * 8) * Math.PI) / 8;
        const x = Math.cos(angle);
        const y = (arc === 0 ? 0.7 : -0.7) + Math.sin(angle) * 0.3;
        return horizontal ? [y, -x] : [x, y];
      }).flat(),
    )
    .join(" ");
}

function cylinderFace(horizontal: boolean): string {
  const transform = horizontal ? 'transform="translate(0 100) rotate(-90)"' : "";
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">' +
    '<ellipse cx="50" cy="15" rx="49" ry="14" fill="white" fill-opacity=".12" stroke="white" stroke-opacity=".8" stroke-width="1.5" ' +
    transform +
    "/></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function cylinder(horizontal: boolean): StylesheetStyle {
  return {
    selector: horizontal ? 'node[kind = "topic"]' : 'node[kind = "database"]',
    style: {
      shape: "polygon",
      "shape-polygon-points": cylinderPolygon(horizontal),
      "background-image": cylinderFace(horizontal),
      "background-width": "100%",
      "background-height": "100%",
      width: horizontal ? 136 : 100,
      height: horizontal ? 44 : 68,
      "text-margin-x": horizontal ? 11 : 0,
      "text-margin-y": horizontal ? 0 : 7,
      "text-max-width": horizontal ? "100px" : "86px",
    },
  };
}

export const componentShapeStyles: StylesheetStyle[] = [
  { selector: 'node[kind = "actor"]', style: { shape: "ellipse", width: 122, height: 54 } },
  { selector: 'node[kind = "external-actor"]', style: { shape: "round-diamond", width: 142, height: 72 } },
  cylinder(true),
  cylinder(false),
  { selector: 'node[kind = "bff"]', style: { shape: "round-tag", width: 124, height: 48 } },
  { selector: 'node[kind = "batch"]', style: { shape: "cut-rectangle", width: 116, height: 48 } },
  { selector: 'node[kind = "eip"]', style: { shape: "hexagon", width: 124, height: 50 } },
];
