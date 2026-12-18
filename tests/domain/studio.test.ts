import { describe, expect, it } from "vitest";
import {
  addSsa,
  addStudioItem,
  createStudioBoard,
  moveStudioNode,
  moveStudioEdge,
  putStudioEdge,
  readStudioBoard,
  removeStudioEdge,
  removeStudioNode,
  renameStudioBoard,
  replaceStudioGroups,
  serializeStudioBoard,
  setStudioComponentState,
  suggestStudioEdges,
  toggleStudioSsa,
} from "../../src/architecture-studio/domain/studio";

const a = {
  id: "card-a",
  label: "SSA Atlas",
  sourceId: "atlas",
  x: 16,
  y: 30,
  groups: [
    { label: "CO A", components: ["CL Commun"] },
    { label: "CO B", components: ["CL Commun", "CL Historique"] },
  ],
};

const b = { id: "card-b", label: "SSA Boréal", sourceId: "boréal", x: 420, y: 29, groups: [] };
const f = { id: "consultation", source: a.sourceId, target: b.sourceId, label: "Consulter" };

describe("architecture studio board", () => {
  it("snapshots hierarchy without deduplicating same-named children of distinct parents", () => {
    const groups = a.groups.map((group) => ({ ...group, components: [...group.components] }));
    const first = addSsa(createStudioBoard(), { ...a, groups });
    groups[0]!.components.push("Changed outside the board");
    const moved = moveStudioNode(toggleStudioSsa(first, a.id), a.id, 100, -20);
    expect(moved.nodes[0]).toMatchObject({ groups: a.groups, collapsed: false, x: 100, y: -20 });
    expect(first.nodes[0]).toMatchObject({ collapsed: true, x: 16, y: 30 });
    expect(addSsa(first, { ...a, id: "other-card" })).toBe(first);
    expect(moveStudioNode(first, a.id, Infinity, 123)).toBe(first);
    expect(replaceStudioGroups(moved, a.id, b.groups).nodes[0]).toMatchObject({ groups: [], x: 100, collapsed: false });
  });

  it("suggests explicit directed SSA exchanges without automatically adding them", () => {
    const first = addSsa(createStudioBoard(), a);
    expect(suggestStudioEdges(first, [f])).toEqual([]);
    const board = addSsa(first, b);
    const suggestions = suggestStudioEdges(board, [
      f,
      f,
      { ...f, id: "reverse", source: b.sourceId, target: a.sourceId },
    ]);
    expect(suggestions).toEqual([
      { id: "imported:consultation", kind: "imported", source: a.id, target: b.id, label: "Consulter" },
      { id: "imported:reverse", kind: "imported", source: b.id, target: a.id, label: "Consulter" },
    ]);
    expect(board.edges).toEqual([]);
    const shown = putStudioEdge(board, suggestions[0]!);
    expect(toggleStudioSsa(shown, b.id).edges).toEqual([suggestions[0]]);
    expect(removeStudioEdge(shown, suggestions[0]!.id).edges).toEqual([]);
    expect(removeStudioNode(shown, b.id).edges).toEqual([]);
  });

  it("allows top-level manual links, but not notes or a fabricated imported link", () => {
    const component = { id: "future", kind: "component", label: "Future API", x: 26, y: 2 } as const;
    const note = { ...component, id: "note1", kind: "note" } as const;
    const board = addStudioItem(addStudioItem(addSsa(createStudioBoard(), a), component), note);
    const manual = { id: "planned", source: a.id, target: component.id, label: "Prévu", kind: "manual" } as const;
    expect(putStudioEdge(board, manual).edges).toEqual([manual]);
    expect(putStudioEdge(board, { ...manual, target: note.id })).toBe(board);
    expect(putStudioEdge(board, { ...manual, kind: "imported" })).toBe(board);
  });

  it("round-trips an editable snapshot and rejects malformed or contradictory storage", () => {
    const board = renameStudioBoard(addSsa(addSsa(createStudioBoard(), a), b), "  Cartographie cible  ");
    const shown = putStudioEdge(board, suggestStudioEdges(board, [f])[0]!);
    expect(readStudioBoard(serializeStudioBoard(shown))).toEqual(shown);
    expect(shown.title).toBe("Cartographie cible");
    expect(readStudioBoard("{")).toBeNull();
    expect(readStudioBoard(JSON.stringify({ ...shown, version: 2 }))).toBeNull();
    expect(readStudioBoard(JSON.stringify({ ...shown, nodes: [shown.nodes[0]] }))).toBeNull();
    expect(readStudioBoard(JSON.stringify({ ...shown, nodes: [...shown.nodes, shown.nodes[0]] }))).toBeNull();
    expect(
      readStudioBoard(JSON.stringify({ ...shown, nodes: [{ ...shown.nodes[0], x: 2e8 }, shown.nodes[1]] })),
    ).toBeNull();
    expect(
      readStudioBoard(
        JSON.stringify({
          ...shown,
          nodes: [{ ...shown.nodes[0], groups: [{ label: "CO", components: [1] }] }, shown.nodes[1]],
        }),
      ),
    ).toBeNull();
  });
});

it("keeps a horizontal route editable without mutating its endpoints, imports, or prior board", () => {
  const board = addSsa(addSsa(createStudioBoard(), a), b);
  const original = suggestStudioEdges(board, [f])[0]!;
  const shown = putStudioEdge(board, original);
  expect(moveStudioEdge(shown, "absent", 1)).toBe(shown);
  expect(moveStudioEdge(shown, original.id, 0)).toBe(shown);
  for (const invalid of [-401, 401, 1.5, Infinity, NaN]) {
    expect(moveStudioEdge(shown, original.id, invalid)).toBe(shown);
    expect(putStudioEdge(shown, { ...original, offsetX: invalid })).toBe(shown);
  }
  for (const invalid of [-401, 401, 0.5, null, "14"]) {
    expect(readStudioBoard(JSON.stringify({ ...shown, edges: [{ ...original, offsetX: invalid }] }))).toBeNull();
  }
  const left = moveStudioEdge(shown, original.id, -400);
  const right = moveStudioEdge(left, original.id, 400);
  expect(left.edges).toEqual([{ ...original, offsetX: -400 }]);
  expect(right.edges).toEqual([{ ...original, offsetX: 400 }]);
  expect(readStudioBoard(serializeStudioBoard(right))).toEqual(right);
  expect(right.nodes).toBe(shown.nodes);
  expect(shown.edges).toEqual([original]);
  expect(suggestStudioEdges(right, [f])).toEqual([original]);
  expect(moveStudioEdge(right, original.id, 400)).toBe(right);
  expect(moveStudioEdge(right, original.id, 0).edges).toEqual([{ ...original, offsetX: 0 }]);
  expect(removeStudioNode(right, a.id).edges).toEqual([]);
});

it("rejects malformed edge records and preserves manual edges when a new kind is submitted under their ID", () => {
  const board = addSsa(addSsa(createStudioBoard(), a), b);
  const shown = putStudioEdge(board, { id: f.id, label: "", source: a.id, target: b.id, kind: "manual" });
  const shifted = moveStudioEdge(shown, f.id, 24);
  const edge = shifted.edges[0]!;
  expect(edge).toMatchObject({ label: "", kind: "manual", offsetX: 24 });
  expect(putStudioEdge(shifted, { ...edge, kind: "imported" })).toBe(shifted);
  for (const invalid of [
    null,
    { ...edge, id: "" },
    { ...edge, source: "" },
    { ...edge, target: "" },
    { ...edge, label: 1 },
    { ...edge, kind: "other" },
    { ...edge, source: edge.target },
  ]) {
    expect(readStudioBoard(JSON.stringify({ ...shifted, edges: [invalid] }))).toBeNull();
  }
  expect(readStudioBoard(serializeStudioBoard({ ...shifted, edges: [edge, edge] }))).toBeNull();
});

it("validates optional border anchors and retains directed endpoints", () => {
  const board = addSsa(addSsa(createStudioBoard(), a), b);
  const edge = suggestStudioEdges(board, [f])[0]!;
  const adjusted = { ...edge, start: { x: 0, y: 0.25 }, end: { x: 0.8, y: 1 } };
  expect(readStudioBoard(serializeStudioBoard(putStudioEdge(board, adjusted)))?.edges).toEqual([adjusted]);
  for (const start of [
    null,
    {},
    { x: 0.5, y: 0.5 },
    { x: 1.1, y: 0 },
    { x: -1, y: 0 },
    { x: 1, y: -1 },
    { x: 0, y: 2 },
    { x: 1, y: "0" },
  ]) {
    expect(readStudioBoard(JSON.stringify({ ...board, edges: [{ ...edge, start }] }))).toBeNull();
  }
});

it("validates optional routing points, state and independent label offsets", () => {
  const board = addSsa(addSsa(createStudioBoard(), a), b);
  const edge = suggestStudioEdges(board, [{ ...f, state: "Futur" }])[0]!;
  const adjusted = { ...edge, waypoints: [{ x: 120, y: 140 }], labelOffset: { x: 10, y: -20 } };
  expect(readStudioBoard(serializeStudioBoard(putStudioEdge(board, adjusted)))?.edges).toEqual([adjusted]);
  for (const bad of [
    { waypoints: [null] },
    { waypoints: [{ x: NaN, y: 0 }] },
    { waypoints: {} },
    { waypoints: Array(101).fill({ x: 1, y: 2 }) },
    { labelOffset: { x: 1000001, y: 0 } },
    { labelOffset: null },
    { state: 12 },
  ]) {
    expect(putStudioEdge(board, { ...edge, ...bad } as typeof edge)).toBe(board);
  }
});

it("stores per-component overrides without changing the prior composition", () => {
  const board = addSsa(createStudioBoard(), a);
  const component = JSON.stringify(["cl", "CO A", "CL Commun"]);
  const marked = setStudioComponentState(board, a.id, component, "modified");
  expect(board.nodes[0]?.componentStates).toBeUndefined();
  expect(marked.nodes[0]?.componentStates?.[component]).toBe("modified");
  expect(readStudioBoard(serializeStudioBoard(marked))).toEqual(marked);
  expect(setStudioComponentState(marked, a.id, component, undefined).nodes[0]?.componentStates).toEqual({});
  expect(
    readStudioBoard(JSON.stringify({ ...marked, nodes: [{ ...marked.nodes[0], componentStates: { key: "purple" } }] })),
  ).toBeNull();
});

it("persists a modified flow state and leaves its imported state intact", () => {
  const board = addSsa(addSsa(createStudioBoard(), a), b);
  const original = { ...suggestStudioEdges(board, [f])[0]!, state: "Existant" };
  const changed = putStudioEdge(board, { ...original, plannedState: "Modifié" });
  const [stored] = readStudioBoard(serializeStudioBoard(changed))?.edges ?? [];
  expect(stored).toMatchObject({ state: "Existant", plannedState: "Modifié" });
});
