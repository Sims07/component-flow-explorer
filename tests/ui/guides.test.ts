// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { importMatrix } from "../../src/flow-exploration/domain/flow-import";
import { importSsaMatrix } from "../../src/flow-exploration/domain/ssa-import";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { buildGuides, type Choice } from "../../src/shell/guides";
import { mountGuide } from "../../src/shell/guide-panel";
import { lineageMatrix } from "../fixtures/lineage";
const reference = importLineageMatrix(lineageMatrix);
const macro = importSsaMatrix(
  [
    ["Nom", "Émetteur", "Patrimoine Émetteur", "Récepteur", "Patrimoine Récepteur"],
    ["Traversée", "Atlas", "Dossiers", "Boréal", "Archives"],
    ["Interne", "Atlas", "Dossiers", "Autre", "Dossiers"],
    ["Inconnu", "Atlas", "Dossiers", "Seul", ""],
  ],
  () => "",
);
const columns = [
  "Nom",
  "Appelant",
  "Nom technique Appelant",
  "Appelé",
  "Middleware",
  "Type d'échange (A/S)",
  "Chiffrement données",
  "Niveau de Sécurité",
];
const technical = importMatrix([
  columns,
  ["Publier", "CL Partagé", "API-A", "CO--Socle", "Bus", "S", "Non", "Élevé"],
  ["Recevoir", "CL Partagé", "API-B", "Autre", "Bus", "A", "", ""],
]);
const data = { reference, macro, technical };
const model = buildGuides(data);
function find(list: Choice[], prefix: string) {
  const choice = list.find((item) => item.label.startsWith(prefix));
  expect(choice, prefix).toBeDefined();
  return choice!;
}
const children = (list: Choice[], prefix: string) => find(list, prefix).next!();
const paths = (...names: string[]) => names.reduce(children, model.guides);
it("keeps the hierarchy without a CO, opens SSA exchanges and asks before crossing ambiguous technical names", () => {
  const branch = paths("Du patrimoine", "Dossiers", "SSA--Atlas");
  expect(find(branch, "Voir les échanges").target?.kind).toBe("system");
  expect(children(branch, "CO non renseigné")[0]?.label).toBe("CL Hérité");
  const list = children(children(branch, "CO--Socle"), "CL Partagé");
  expect(list.some((item) => item.target?.kind === "flow")).toBe(false);
  expect(children(list, "API-A").map((item) => item.label)).toEqual(["Explorer les dépendances", "Publier"]);
  expect(children(list, "API-B")[1]?.label).toBe("Recevoir");
  expect(paths("Qualité", "Ambigu")).toHaveLength(1);
  expect(paths("Qualité", "Sans correspondance").some((item) => item.label === "CL Hérité")).toBe(true);
  expect(paths("Qualité", "Unique").some((item) => item.label === "CO--Socle")).toBe(true);
  expect(paths("Qualité", "Unique", "CO--Socle")[1]?.target?.kind).toBe("ssa");
});
it("keeps real deliveries separate and counts distinct systems", () => {
  expect(paths("Impact", "Module Atlas · 2026-02")[1]?.label).toBe("CL Partagé");
  expect(paths("Impact", "Module Atlas · 2026-03")[1]?.label).toBe("CL Hérité");
  expect(paths("CL dépréciés", "CL Hérité")).toHaveLength(1);
  expect(paths("CL mutualisés", "CL Partagé")).toHaveLength(2);
  expect(paths("Échanges inter")).toHaveLength(1);
  expect(paths("Dépendances")[0]?.detail).toBe("2 flux");
  expect(paths("Couplages").map((item) => item.label)).toEqual(["Publier"]);
  expect(paths("Sécurité", "Au moins une protection déclarée").map((item) => item.label)).toEqual(["Publier"]);
  expect(paths("Sécurité", "Au moins une protection non renseignée")).toHaveLength(2);
  expect(paths("Sécurité", "Élevé")[0]?.detail).toContain("Chiffrement : Non · Signature : Non renseigné");
  expect(paths("Sécurité", "Niveau non renseigné")[0]?.detail).toContain("Chiffrement : Non renseigné");
});
it("recognizes unique components without fabricating a missing source", () => {
  const single = importMatrix([columns, ["Lecture", "CL Partagé", "API-A", "Autre"]]);
  const first = reference.rows[0]!;
  const unique = buildGuides({ ...data, technical: single });
  expect(unique.software(first).at(-1)?.label).toBe("Lecture");
  expect(unique.software(reference.rows[1]!).at(-1)?.label).toBe("Sans correspondance");
  const only = buildGuides({ reference, macro: null, technical: null });
  expect(only.guides).toHaveLength(4);
  expect(only.software(first).at(-1)?.detail).toContain("Importez");
});
it("restores paging and filters after opening a guide result and releases old sources", () => {
  const panel = document.createElement("section");
  const open = vi.fn();
  const many = importMatrix([
    columns,
    ...Array.from({ length: 35 }, (_, i) => ["Échange " + i, "CL Partagé", "API-A", "Cible", "Bus", "S"]),
  ]);
  const guide = mountGuide(panel, () => ({ ...data, technical: many }), open);
  const click = (label: string) => {
    const button = [...panel.querySelectorAll("button")].find((item) => item.textContent.startsWith(label));
    expect(button, label).toBeDefined();
    button!.click();
  };
  guide.start();
  click("Couplages");
  click("Page suivante");
  expect(panel.textContent).toContain("31–35");
  const restore = guide.capture();
  click("Page précédente");
  restore();
  click("Échange 31");
  expect(open).not.toHaveBeenCalled();
  expect(panel.querySelector("aside")?.textContent).toContain("Échange 31");
  click("Ouvrir dans l’explorateur");
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ kind: "flow" }));
  const input = panel.querySelector("input")!;
  input.value = "echange 12";
  input.dispatchEvent(new Event("input"));
  expect(panel.querySelectorAll(".guide-items button")).toHaveLength(1);
  click("Explorer pas à pas");
  guide.start(true);
  expect(guide.route()).toEqual(["Explorer pas à pas", "Du patrimoine aux flux"]);
  guide.fromCl(reference.rows[0]!);
  expect(panel.textContent).toContain("Échange 0");
  guide.reset();
  expect(panel.hidden).toBe(true);
});

it("displays deprecated components immediately and inspects usages without entering a level", () => {
  const panel = document.createElement("section");
  const open = vi.fn();
  const guide = mountGuide(panel, () => data, open);
  guide.start();
  const click = (label: string) => {
    const button = [...panel.querySelectorAll("button")].find((item) => item.textContent.startsWith(label));
    expect(button, label).toBeDefined();
    button!.click();
  };
  click("CL dépréciés");
  expect(panel.querySelector("table")?.textContent).toContain("CL Hérité");
  click("CL Hérité");
  expect(panel.querySelector("aside")?.textContent).toContain("SSA--Atlas");
  expect(guide.route()).toEqual(["Explorer pas à pas", "CL dépréciés"]);
  expect(open).not.toHaveBeenCalled();
  click("Fermer le détail");
  expect(panel.querySelector("table")?.textContent).toContain("CL Hérité");
  click("Explorer pas à pas");
  click("Sécurité");
  expect(panel.querySelectorAll("tbody tr")).toHaveLength(2);
  click("Au moins une protection déclarée absente");
  expect(panel.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(panel.querySelector("tbody")?.textContent).toContain("Publier");
});

it("renders an appropriate visual for every analysis from the same filtered rows", () => {
  const panel = document.createElement("section");
  const guide = mountGuide(panel, () => data, vi.fn());
  for (const [label, title] of [
    ["CL dépréciés", "Rattachements dépréciés par CL"],
    ["CL mutualisés", "Classement des CL par nombre de SSA"],
    ["Impact", "Portée potentielle des livraisons"],
    ["Échanges inter", "Matrice des échanges entre patrimoines"],
    ["Dépendances", "Répartition des flux par middleware"],
    ["Sécurité", "Protections et niveaux déclarés"],
    ["Couplages", "Appels synchrones"],
    ["Qualité", "Correspondances par statut"],
  ]) {
    guide.start();
    [...panel.querySelectorAll("button")].find((button) => button.textContent.startsWith(label!))!.click();
    const visual = panel.querySelector(".guide-visual")!;
    expect(visual.textContent, label).toContain(title);
    expect(panel.querySelectorAll(".guide-table tbody tr").length).toBeGreaterThan(0);
    if (label === "Échanges inter") {
      expect(visual.querySelector("td")?.textContent).toBe("1");
      expect(visual.textContent).toContain("Archives");
    } else if (label === "Couplages") {
      expect(visual.textContent).toContain("API-A");
      expect(visual.textContent).not.toContain("API-B");
    } else {
      expect(visual.querySelector("meter")?.value).toBeGreaterThan(0);
    }
    const input = panel.querySelector("input")!;
    input.value = "aucun-résultat-XYZ";
    input.dispatchEvent(new Event("input"));
    expect(panel.querySelector(".guide-visual")).toBeNull();
    expect(panel.querySelector(".guide-table tbody")?.children).toHaveLength(0);
  }
});
