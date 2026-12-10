import { expect, it } from "vitest";
import { fitNodeLabel } from "../../src/flow-exploration/adapters/node-labels";

const label = (name: string) => ({ id: "fake", label: name, type: "", kind: "database" as const });
const measure = (value: string, size: number) => Array.from(value).length * size * 0.65;

it("keeps short names at the standard size and moves longer names onto a second line", () => {
  expect(fitNodeLabel(label("Dossiers"), "architecture", measure)).toEqual({
    text: "Dossiers",
    size: 13,
    clipped: false,
  });
  expect(fitNodeLabel(label("Archives Clients"), "architecture", measure)).toEqual({
    text: "Archives\nClients",
    size: 13,
    clipped: false,
  });
});

it("shrinks only when needed and bounds the result to two lines without splitting surrogate pairs", () => {
  const full = "Référentiel Commandes";
  const fitted = fitNodeLabel(label(full), "architecture", measure);
  expect(fitted.text.replace("\n", " ")).toBe(full);
  expect(fitted.clipped).toBe(false);
  expect(fitted.size).toBeLessThan(13);
  const clipped = fitNodeLabel(label("🧭".repeat(200)), "architecture", measure);
  expect(clipped.clipped).toBe(true);
  expect(clipped.text.split("\n")).toHaveLength(2);
  expect(clipped.text).toMatch(/^(?:🧭)+\n(?:🧭)+…$/u);
  expect(clipped.text.split("\n").every((line) => measure(line, clipped.size) <= 84)).toBe(true);
});

it("prefers keeping words intact over forcing a larger font across two lines", () => {
  const fitted = fitNodeLabel(
    label("BDD Archives Clients"),
    "architecture",
    (value, size) => value.length * size * 0.6,
  );
  expect(fitted.text).toBe("BDD Archives\nClients");
  expect(fitted.clipped).toBe(false);
  expect(fitted.size).toBe(11);
});
