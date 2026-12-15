import { describe, expect, it } from "vitest";
import {
  addSsa,
  addStudioItem,
  createStudioBoard,
  moveStudioNode,
  putStudioEdge,
  readStudioBoard,
  removeStudioEdge,
  removeStudioNode,
  renameStudioBoard,
  replaceStudioGroups,
  serializeStudioBoard,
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
