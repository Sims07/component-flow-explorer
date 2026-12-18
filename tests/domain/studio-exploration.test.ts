import { expect, it } from "vitest";
import { lifecycle, neighboringFlows, shortestStudioPath } from "../../src/architecture-studio/domain/exploration";
const flows = [
  { id: "ab", source: "a", target: "b", label: "ab" },
  { id: "bc", source: "b", target: "c", label: "bc" },
  { id: "ca", source: "c", target: "a", label: "ca" },
  { id: "cd", source: "c", target: "d", label: "cd" },
  { id: "db", source: "d", target: "b", label: "db" },
];
it("finds minimal directed paths and direct neighbors even with cycles", () => {
  expect(shortestStudioPath(flows, "a", "d").map((f) => f.id)).toEqual(["ab", "bc", "cd"]);
  expect(shortestStudioPath(flows, "a", "a")).toEqual([]);
  expect(shortestStudioPath(flows, "a", "z")).toEqual([]);
  expect(shortestStudioPath(flows, "z", "a")).toEqual([]);
  expect(
    shortestStudioPath([...flows, { id: "ad", source: "a", target: "d", label: "direct" }], "a", "d").map((f) => f.id),
  ).toEqual(["ad"]);
  expect(neighboringFlows(flows, "b", "in").map((f) => f.id)).toEqual(["ab", "db"]);
  expect(neighboringFlows(flows, "b", "out").map((f) => f.id)).toEqual(["bc"]);
});
it("only classifies explicit lifecycle terms", () => {
  expect(lifecycle(" À supprimer ")).toBe("retiring");
  expect(lifecycle("Futur")).toBe("future");
  expect(lifecycle("Nouveau")).toBe("future");
  expect(lifecycle("Nouvelle")).toBe("future");
  expect(lifecycle("Archivé")).toBe("retiring");
  expect(lifecycle("Modifié")).toBe("modified");
  expect(lifecycle("Archives")).toBe("unknown");
  expect(lifecycle("En production")).toBe("existing");
  expect(lifecycle("En cours d’étude")).toBe("unknown");
  expect(lifecycle()).toBe("unknown");
});
