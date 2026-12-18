import { lifecycle } from "../domain/exploration";
export interface DrawioNode {
  id: string;
  label: string;
  kind: "ssa" | "co" | "cl" | "component" | "note";
  x: number;
  y: number;
  width: number;
  height: number;
  parentId?: string;
  paint?: { readonly border: string; readonly background: string };
}

export interface DrawioEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: "imported" | "manual";
  points?: readonly { x: number; y: number }[];
  state?: string;
  plannedState?: string;
  strokeColor?: string;
  labelOffset?: { x: number; y: number };
}

const escapeXml = (text: string): string =>
  Array.from(text, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "\t":
        return "&#9;";
      case "\r":
        return "&#13;";
      case "\n":
        return "&#10;";
      default: {
        const point = character.codePointAt(0) ?? 0;
        return point >= 0x20 && !(point >= 0xd800 && point <= 0xdfff) && point !== 0xfffe && point !== 0xffff
          ? character
          : "\uFFFD";
      }
    }
  }).join("");

const common = "html=0;whiteSpace=wrap;fontColor=#172c28;strokeColor=#9cb59e;";
const styles: Record<DrawioNode["kind"], string> = {
  ssa: common + "rounded=1;arcSize=8;fillColor=#f3f6eb;container=1;verticalAlign=top;spacingTop=10;fontStyle=1;",
  co: common + "rounded=1;arcSize=8;fillColor=#fffdf7;container=1;verticalAlign=top;spacingTop=8;",
  cl: common + "shape=component;fillColor=#fbfaf1;",
  component: common + "shape=component;fillColor=#e9f1e7;",
  note: common + "shape=note;size=14;fillColor=#fff4d6;",
};

/** Serializes an uncompressed, locally editable diagrams.net document. */
export function exportDrawio(title: string, nodes: readonly DrawioNode[], edges: readonly DrawioEdge[]): string {
  const identities = new Map<string, { xmlId: string; node: DrawioNode }>();
  for (const [index, node] of nodes.entries()) {
    if (identities.has(node.id)) throw new Error("Un composant du schéma est en double.");
    identities.set(node.id, { xmlId: "n" + (index + 2), node });
  }
  const vertices = nodes.map((node) => {
    const xmlId = identities.get(node.id)!.xmlId;
    const parent = node.parentId === undefined ? undefined : identities.get(node.parentId);
    const x = node.x - (parent?.node.x ?? 0);
    const y = node.y - (parent?.node.y ?? 0);
    const hex = /^#[0-9a-f]{6}$/i;
    const palette =
      node.paint && hex.test(node.paint.border) && hex.test(node.paint.background) ? node.paint : undefined;
    const style =
      styles[node.kind]
        .split(";")
        .filter((part) => !palette || !/^(?:strokeColor|fillColor)=/.test(part))
        .join(";") + (palette ? `strokeColor=${palette.border};fillColor=${palette.background};` : "");
    const attr = `id="${xmlId}" value="${escapeXml(node.label)}" style="${style}"`;
    const geometry = `<mxGeometry x="${x}" y="${y}" width="${node.width}" height="${node.height}" as="geometry"/>`;
    return `<mxCell ${attr} vertex="1" parent="${parent?.xmlId ?? "1"}">${geometry}</mxCell>`;
  });
  const connectors = edges.flatMap((edge, index) => {
    const source = identities.get(edge.source);
    const target = identities.get(edge.target);
    if (!source || !target) return [];
    const state = lifecycle(edge.plannedState ?? edge.state);
    const dash =
      state === "future"
        ? "dashed=1;dashPattern=8 4;"
        : state === "retiring"
          ? "dashed=1;dashPattern=2 5;"
          : edge.kind === "manual"
            ? "dashed=1;strokeColor=#796b49;"
            : "dashed=0;strokeColor=#276348;";
    const color =
      edge.strokeColor && /^#[0-9a-f]{6}$/i.test(edge.strokeColor)
        ? edge.strokeColor
        : state === "future"
          ? "#416fa1"
          : state === "retiring"
            ? "#a84632"
            : undefined;
    const paint = color ? dash.replace(/strokeColor=[^;]+;/, "") + `strokeColor=${color};` : dash;
    const waypoints = edge.points?.slice(1, -1) ?? [];
    const start = edge.points?.[0];
    const end = edge.points?.at(-1);
    const anchor = (name: "exit" | "entry", node: DrawioNode, point: { x: number; y: number }) =>
      `${name}X=${(point.x - node.x) / node.width};${name}Y=${(point.y - node.y) / node.height};${name}Perimeter=0;`;
    const style =
      (waypoints.length ? "noEdgeStyle=1;" : "edgeStyle=orthogonalEdgeStyle;") +
      "rounded=0;html=0;endArrow=block;endFill=1;" +
      paint +
      (start && end ? anchor("exit", source.node, start) + anchor("entry", target.node, end) : "");
    const points = waypoints.length
      ? '<Array as="points">' + waypoints.map(({ x, y }) => `<mxPoint x="${x}" y="${y}"/>`).join("") + "</Array>"
      : "";
    const offset = edge.labelOffset ? `<mxPoint x="${edge.labelOffset.x}" y="${edge.labelOffset.y}" as="offset"/>` : "";
    const geometry =
      points || offset
        ? '<mxGeometry relative="1" as="geometry">' + points + offset + "</mxGeometry>"
        : '<mxGeometry relative="1" as="geometry"/>';
    return [
      `<mxCell id="e${index + 2}" value="${escapeXml(edge.label)}" style="${style}" edge="1" parent="1" source="${source.xmlId}" target="${target.xmlId}">${geometry}</mxCell>`,
    ];
  });
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<mxfile><diagram id="studio" name="${escapeXml(title)}"><mxGraphModel grid="1" gridSize="10" page="0"><root>` +
    '<mxCell id="0"/><mxCell id="1" parent="0"/>' +
    [...vertices, ...connectors].join("") +
    "</root></mxGraphModel></diagram></mxfile>"
  );
}
