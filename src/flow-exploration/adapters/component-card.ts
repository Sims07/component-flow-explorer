import type { StylesheetStyle } from "cytoscape";
import type { ComponentKind } from "../domain/component-kind";

const symbols: Record<ComponentKind, readonly [string, string]> = {
  front: ["Front", "M2 4h20v14H2zM8 22h8m-4-4v4"],
  service: ["API", "M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"],
  bff: ["BFF", "M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 18l10 5 10-5"],
  database: ["Base", "M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0"],
  generic: ["Composant", "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10"],
  actor: ["Acteur", "M7 7a5 5 0 1 0 10 0 5 5 0 1 0-10 0M3 22a9 8 0 0 1 18 0"],
  "external-actor": ["Externe", "M12 4H3v17h17v-9M10 14 22 2M14 2h8v8"],
  "am-gateway": ["Passerelle", "M12 2l9 4q0 12-9 16Q3 18 3 6zM8 12l3 3 5-6"],
  batch: ["Batch", "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2"],
  topic: ["Topic", "M5 5q-7 7 0 14M19 5q7 7 0 14M9 8q-4 4 0 8M15 8q4 4 0 8M12 11v2"],
  eip: ["EIP", "M2 5h9l5 7h6M2 19h9l5-7M18 8l4 4-4 4"],
  esb: ["ESB", "M2 6h20l-4-4m4 16H2l4 4M2 12h20"],
};

export function cardIcon(kind: ComponentKind, ink: string) {
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="${symbols[kind][1]}"/></svg>`,
    )
  );
}

// Only local paths, palette values and numeric counts enter this image. Names stay in Cytoscape.
export function cardArtwork(kind: ComponentKind, count: number, ink: string, fill: string) {
  const [label, path] = symbols[kind];
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="62">
  <rect x="7" y="12" width="28" height="28" rx="7" fill="${fill}"/>
  <path transform="translate(11 16) scale(.75)" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="${path}"/>
  <text x="75" y="55" text-anchor="middle" fill="${ink}" font-family="sans-serif" font-size="11.5">${label} · ${count} flux</text></svg>`)
  );
}

export const cardStyle: StylesheetStyle = {
  selector: "node[card = 1]",
  style: {
    shape: "round-rectangle",
    width: 150,
    height: 62,
    "background-opacity": 1,
    "text-valign": "center",
    "background-fit": "none",
    "background-color": "#ffffff",
    "border-color": "#b9cfcd",
    "border-width": 1,
    "background-image": "data(artwork)",
    "background-width": "100%",
    "background-height": "100%",
    "text-margin-x": 15,
    "text-margin-y": -7,
    "font-weight": 600,
    color: "#183438",
  },
};
