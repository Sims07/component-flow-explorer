import type { StylesheetStyle } from "cytoscape";
import type { ComponentKind } from "../domain/component-kind";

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

function svgUrl(height: number, body: string): string {
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="' +
        height +
        '" viewBox="0 0 100 ' +
        height +
        '">' +
        body +
        "</svg>",
    )
  );
}

function cylinderFace(horizontal: boolean): string {
  const transform = horizontal ? 'transform="translate(0 100) rotate(-90)"' : "";
  return (
    '<ellipse cx="50" cy="15" rx="49" ry="14" fill="white" fill-opacity=".12" stroke="white" stroke-opacity=".8" stroke-width="1.5" ' +
    transform +
    "/>"
  );
}

function cylinder(horizontal: boolean): StylesheetStyle {
  return {
    selector: horizontal ? 'node[kind = "topic"]' : 'node[kind = "database"]',
    style: {
      shape: "polygon",
      "shape-polygon-points": cylinderPolygon(horizontal),
      "background-image": svgUrl(100, cylinderFace(horizontal)),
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

const routingPath = "M18 29H35L62 50H83M18 71H35L62 50M67 35L83 50L67 65";

export function esbRoutingIcon(ink: string): string {
  return svgUrl(
    100,
    '<path d="' +
      routingPath +
      '" fill="none" stroke="' +
      ink +
      '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  );
}

const outlines = {
  "external-actor": {
    shape: "round-diamond",
    width: 142,
    height: 72,
    path: "M4 20Q4 18 10 16L44 3Q50 1 56 3L90 16Q96 18 96 20Q96 22 90 24L56 37Q50 39 44 37L10 24Q4 22 4 20Z",
  },
  bff: {
    shape: "round-tag",
    width: 124,
    height: 48,
    path: "M8 5H70Q75 5 80 9L94 18Q97 20 94 22L80 31Q75 35 70 35H8Q4 35 4 31V9Q4 5 8 5Z",
  },
  "am-gateway": { shape: "pentagon", width: 148, height: 66, path: "M50 1L96 15L79 38H21L4 15Z" },
  batch: { shape: "cut-rectangle", width: 116, height: 48, path: "M14 4H86L96 14V26L86 36H14L4 26V14Z" },
  eip: { shape: "hexagon", width: 124, height: 50, path: "M25 4H75L96 20L75 36H25L4 20Z" },
} as const;

export const componentShapeStyles: StylesheetStyle[] = [
  cylinder(true),
  cylinder(false),
  {
    selector: 'node[kind = "esb"]',
    style: {
      shape: "barrel",
      width: 150,
      height: 48,
      "background-color": "data(paper)",
      "border-color": "data(ink)",
      "border-width": 1.5,
      color: "data(ink)",
      "background-image": "data(symbol)",
      "background-width": "24px",
      "background-height": "24px",
      "background-position-x": "8%",
      "text-margin-x": 12,
      "text-max-width": "110px",
    },
  },
  {
    selector: 'node[kind = "actor"]',
    style: {
      shape: "rectangle",
      width: 52,
      height: 57,
      "background-opacity": 0,
      "background-image": "data(symbol)",
      "background-fit": "contain",
      "background-width": "100%",
      "background-height": "100%",
      color: "#24384c",
      "text-valign": "bottom",
      "text-margin-y": 3,
      "text-max-width": "110px",
    },
  },
  ...Object.entries(outlines).map(([kind, { shape, width, height }]) => ({
    selector: 'node[kind = "' + kind + '"]',
    style: { shape, width, height },
  })),
];

export function componentSymbol(kind: ComponentKind, fill: string): string {
  if (kind === "esb") {
    return svgUrl(
      40,
      '<path d="M12 5Q2 20 12 35H88Q98 20 88 5Z" fill="' +
        fill +
        '"/><path transform="translate(30 0) scale(.4)" d="' +
        routingPath +
        '" fill="none" stroke="white" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
    );
  }
  if (kind === "actor") {
    return svgUrl(
      100,
      '<circle cx="50" cy="17" r="13" fill="' +
        fill +
        '"/>' +
        '<path d="M50 34v27m-25-14h50M50 61 29 92m21-31 21 31" fill="none" stroke="' +
        fill +
        '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
    );
  }
  if (kind === "topic" || kind === "database") {
    const horizontal = kind === "topic";
    const coordinates = cylinderPolygon(horizontal)
      .split(" ")
      .map((value) => ((Number(value) + 1) * 50).toFixed(2));
    return svgUrl(
      40,
      '<svg x="' +
        (horizontal ? '4" width="92' : '32" width="36') +
        '" y="2" height="36" viewBox="0 0 100 100" preserveAspectRatio="none">' +
        '<polygon points="' +
        coordinates.join(" ") +
        '" fill="' +
        fill +
        '"/>' +
        cylinderFace(horizontal) +
        "</svg>",
    );
  }
  if (kind === "front" || kind === "service" || kind === "generic") {
    return svgUrl(40, '<rect x="4" y="5" width="92" height="30" rx="6" fill="' + fill + '"/>');
  }
  return svgUrl(40, '<path d="' + outlines[kind].path + '" fill="' + fill + '"/>');
}
