import cytoscape from "cytoscape";
import { describe, expect, it } from "vitest";
import { highlightSelection } from "../../src/flow-exploration/adapters/cytoscape-renderer";

function fixture() {
  const edges = [
    ["root-a", "intermediate"],
    ["root-b", "intermediate"],
    ["intermediate", "target"],
    ["intermediate", "target"],
    ["target", "cycle"],
    ["cycle", "target"],
    ["target", "leaf"],
    ["intermediate", "side"],
    ["outside", "leaf"],
    ["target", "target"],
  ] as const;
  const nodes = [...new Set(edges.flat())].map((id) => ({ data: { id: "n:" + id } }));
  return cytoscape({
    headless: true,
    elements: nodes.concat(
      edges.map(([source, target], id) => ({ data: { id: "e:" + id, source: "n:" + source, target: "n:" + target } })),
    ),
  });
}

describe("architecture caller focus", () => {
  it("highlights every caller branch through its root without highlighting outgoing side paths", () => {
    const core = fixture();
    try {
      highlightSelection(core, { kind: "node", id: "target" }, true);
      expect(
        core
          .nodes()
          .filter((item) => !item.hasClass("dimmed"))
          .map((node) => node.id())
          .sort(),
      ).toEqual(["n:cycle", "n:intermediate", "n:root-a", "n:root-b", "n:target"]);
      expect(
        core
          .edges()
          .filter((item) => !item.hasClass("dimmed"))
          .map((edge) => edge.id())
          .sort(),
      ).toEqual(["e:0", "e:1", "e:2", "e:3", "e:4", "e:5", "e:9"]);
      // A filtered-out return path leaves only a downstream edge.
      core.getElementById("e:5").remove();
      highlightSelection(core, { kind: "node", id: "target" }, true);
      expect(core.getElementById("n:cycle").hasClass("dimmed")).toBe(true);
      expect(core.getElementById("e:4").hasClass("dimmed")).toBe(true);
      highlightSelection(core, null, true);
      expect(core.elements(".dimmed")).toHaveLength(0);
    } finally {
      core.destroy();
    }
  });

  it("keeps flow selection and non-architecture one-hop highlighting unchanged", () => {
    const core = fixture();
    try {
      highlightSelection(core, { kind: "node", id: "target" });
      expect(core.getElementById("n:root-a").hasClass("dimmed")).toBe(true);
      expect(core.getElementById("n:leaf").hasClass("dimmed")).toBe(false);
      highlightSelection(core, { kind: "flow", id: "2" }, true);
      expect(
        core
          .elements()
          .filter((item) => !item.hasClass("dimmed"))
          .map((item) => item.id())
          .sort(),
      ).toEqual(["e:2", "n:intermediate", "n:target"]);
      highlightSelection(core, { kind: "node", id: "root-a" }, true);
      expect(
        core
          .elements()
          .filter((item) => !item.hasClass("dimmed"))
          .map((item) => item.id()),
      ).toEqual(["n:root-a"]);
    } finally {
      core.destroy();
    }
  });
});
