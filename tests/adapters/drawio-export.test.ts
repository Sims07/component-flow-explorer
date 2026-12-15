// @vitest-environment jsdom
import { expect, it } from "vitest";
import { exportDrawio, type DrawioNode } from "../../src/architecture-studio/adapters/drawio-export";

it("exports editable nested components and distinct orthogonal edges while preserving text safely", () => {
  const nodes: DrawioNode[] = [
    { id: "1", label: "Dossiers & usages", kind: "ssa", x: 100, y: 120, width: 410, height: 300 },
    { id: "0", parentId: "1", label: 'CO "<Atlas>"', kind: "co", x: 125, y: 170, width: 350, height: 200 },
    { id: "e2", parentId: "0", label: "CL <script>\nLigne 2", kind: "cl", x: 155, y: 210, width: 110, height: 55 },
    { id: '"', label: "À prévoir", kind: "note", x: 605, y: 98, width: 90, height: 50 },
  ];
  const xml = exportDrawio('Vue "1" & test', nodes, [
    { id: "n2", source: "1", target: '"', label: "Consulter & lire", kind: "imported" },
    { id: "n2", source: "e2", target: '"', label: "Prévoir <option>", kind: "manual" },
    { id: "invisible", source: "absent", target: "0", label: "Non affiché", kind: "manual" },
  ]);
  const document = new DOMParser().parseFromString(xml, "application/xml");
  expect(document.querySelector("parsererror")).toBeNull();
  expect(document.querySelector("diagram")?.getAttribute("name")).toBe('Vue "1" & test');
  const cells = [...document.querySelectorAll("mxCell")];
  const byValue = (value: string) => cells.find((cell) => cell.getAttribute("value") === value)!;
  const ssa = byValue(nodes[0]!.label);
  const co = byValue(nodes[1]!.label);
  const cl = byValue(nodes[2]!.label);
  expect(co.getAttribute("parent")).toBe(ssa.getAttribute("id"));
  expect(cl.getAttribute("parent")).toBe(co.getAttribute("id"));
  expect(cl.getAttribute("style")).toContain("shape=component;");
  expect(cl.firstElementChild?.getAttribute("x")).toBe("30");
  expect(cl.firstElementChild?.getAttribute("y")).toBe("40");
  const edges = cells.filter((cell) => cell.getAttribute("edge") === "1");
  expect(edges).toHaveLength(2);
  expect(edges.map((cell) => cell.getAttribute("source"))).toEqual([ssa.getAttribute("id"), cl.getAttribute("id")]);
  expect(edges.every((cell) => cell.getAttribute("style")?.includes("orthogonalEdgeStyle"))).toBe(true);
  expect(edges[0]?.getAttribute("style")).toContain("dashed=0;");
  expect(edges[1]?.getAttribute("style")).toContain("dashed=1;");
  expect(new Set(cells.map((cell) => cell.getAttribute("id"))).size).toBe(cells.length);
  expect(document.querySelector("script")).toBeNull();
});

it("exports adjusted connectors with draggable waypoints and pinned endpoints", () => {
  const shape = { kind: "ssa" as const, label: "Fictif", width: 100, height: 100 };
  const doc = exportDrawio(
    "Scène",
    [
      { ...shape, id: "a", x: 10, y: 30 },
      { ...shape, id: "b", x: 310, y: 90 },
    ],
    [
      {
        id: "f",
        source: "a",
        target: "b",
        label: "Lire",
        kind: "imported",
        points: [
          { x: 110, y: 80 },
          { x: 165, y: 80 },
          { x: 165, y: 140 },
          { x: 310, y: 140 },
        ],
      },
    ],
  );
  const xml = new DOMParser().parseFromString(doc, "application/xml");
  const cell = xml.querySelector('mxCell[edge="1"]')!;
  expect(cell.getAttribute("style")).toContain("exitX=1;exitY=0.5;exitPerimeter=0;entryX=0;entryY=0.5;");
  expect(cell.getAttribute("source")).toBe("n2");
  expect(cell.getAttribute("target")).toBe("n3");
  expect([...cell.querySelectorAll("mxPoint")].map((point) => point.getAttribute("x"))).toEqual(["165", "165"]);
});
