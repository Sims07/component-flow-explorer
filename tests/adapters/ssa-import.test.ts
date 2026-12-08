import { describe, expect, it } from "vitest";
import { createSsaFileImporter, normalizeSsaUrl } from "../../src/flow-exploration/adapters/ssa-file-importer";
import {
  findSsaHeader,
  fitsSsaSnapshot,
  importSsaMatrix,
  restoreSsaSnapshot,
  SSA_HEADERS,
  ssaSnapshot,
} from "../../src/flow-exploration/domain/ssa-import";
import type { SsaMatrix } from "../../src/flow-exploration/domain/ssa-import";
import { ssaWorkbookBytes } from "../fixtures/ssa-workbook";

const sheet: SsaMatrix = [
  ["Documentation fictive"],
  [
    "Nom",
    "État",
    "  Émetteur",
    "Code SSA   Emetteur",
    "Patrimoine   Emetteur",
    "Url site projet   de l’Emetteur",
    "RÉCEPTEUR",
    "CODE SSA   Récepteur",
    "Patrimoine   Récepteur",
    "Url site projet   du Récepteur",
  ],
  [
    "Connexion initiale",
    "Actif",
    "Annuaire",
    "001",
    "Identité",
    "HTTPS://example.test/ssa",
    "Annuaire",
    "002",
    "Socle",
    "",
  ],
  [
    "Connexion parallèle",
    "Historique",
    "Nom divergent",
    "001",
    "Identité",
    "https://example.test/ssa",
    "Annuaire",
    "002",
    "Socle",
    "",
  ],
  ["Retour", "", "Annuaire", "002", "Autre", "javascript:alert(1)", "Annuaire", "001", "", ""],
  ["Boucle", "Actif", "Annuaire", "002", "", "", "Annuaire", "002", "Socle", ""],
  ["Récepteur manquant", "Actif", "Annuaire", "002", "", "", "Système sans code", "", "", ""],
  ["Code numérique", "Actif", "Annuaire", 3, "", "", "Annuaire", "002", "", ""],
  [],
];
const exporter = createSsaFileImporter();
const dataset = () => importSsaMatrix(sheet, normalizeSsaUrl);
const bytes = (text: string) => new TextEncoder().encode(text).buffer;
const basic = [SSA_HEADERS, ["Flux", "Actif", "Source", "0001", "", "", "Cible", "0012", "", ""]];

describe("SSA schema and identity", () => {
  it("uses names even with conflicting codes while preserving each exchange and its state", () => {
    const { graph, systems, states, warnings } = dataset();
    expect(graph.flows.map(({ source, target }) => [source, target])).toEqual([
      ["name:Annuaire", "name:Annuaire"],
      ["name:Nom divergent", "name:Annuaire"],
      ["name:Annuaire", "name:Annuaire"],
      ["name:Annuaire", "name:Annuaire"],
      ["name:Annuaire", "name:Système sans code"],
      ["name:Annuaire", "name:Annuaire"],
    ]);
    expect(graph.flows.every((flow) => flow.exchange === "unknown")).toBe(true);
    expect(states.get("ssa-flow-4")).toBe("Historique");
    expect(systems).toEqual([
      { id: "name:Annuaire", code: "", name: "Annuaire", patrimoine: "", projectUrl: "https://example.test/ssa" },
      {
        id: "name:Nom divergent",
        code: "001",
        name: "Nom divergent",
        patrimoine: "Identité",
        projectUrl: "https://example.test/ssa",
      },
      { id: "name:Système sans code", code: "", name: "Système sans code", patrimoine: "", projectUrl: "" },
    ]);
    expect(warnings.join(" ")).toMatch(/URL de projet.*2 champs contradictoires/);
  });

  it("uses the exact trimmed names without requiring code columns, stripping prefixes or folding case", () => {
    const { graph, warnings } = importSsaMatrix(
      [
        ["Émetteur", "Récepteur"],
        [" SSA Préfixe ", "SSA Annuaire"],
        ["SSA Annuaire", "SSA préfixe"],
        ["", "SSA Annuaire"],
        [999, "SSA Annuaire"],
      ],
      normalizeSsaUrl,
    );
    expect(graph.components.map(({ name }) => name)).toEqual(["SSA Préfixe", "SSA Annuaire", "SSA préfixe"]);
    expect(graph.flows).toHaveLength(2);
    expect(warnings.join(" ")).toMatch(/nom Émetteur ou Récepteur absent ou non textuel.*2/);
  });

  it("rejects malformed, missing and ambiguous header rows without guessing", () => {
    expect(findSsaHeader([["Nom", "Appelant", "Appelé"]])).toBeNull();
    expect(() => importSsaMatrix([["Émetteur", "Récepteur"]], normalizeSsaUrl)).toThrow(/Aucun flux SSA/);
    expect(() => findSsaHeader([[...SSA_HEADERS, "Etât"]])).toThrow(/même nom/);
    expect(() => findSsaHeader([SSA_HEADERS, [new Date(0), true], SSA_HEADERS])).toThrow(/Plusieurs lignes/);
    expect(() => importSsaMatrix([SSA_HEADERS, ["", null, "A", 111, "", "", null, 222]], normalizeSsaUrl)).toThrow(
      /Aucun flux SSA/,
    );
  });
});

describe("explicit SSA file import", () => {
  it("loads untyped CSV codes losslessly and supports Excel's separator declaration", async () => {
    for (const separator of [";", ",", "\t"]) {
      const prefix = separator === "\t" ? "" : `sep=${separator}\n`;
      const result = await exporter.read(
        "fictif.CSV",
        bytes(prefix + basic.map((row) => row.join(separator)).join("\n")),
      );
      expect(result.label).toBe("fictif.CSV");
      expect(result.dataset.systems.map((system) => system.code)).toEqual(["0001", "0012"]);
    }
  });

  it("rejects technical imports, invalid CSV, unsupported types and unqualified workbooks", async () => {
    await expect(exporter.read("flux.csv", bytes("Appelant;Appelé\nA;B"))).rejects.toThrow(/En-têtes SSA/);
    await expect(exporter.read("flux.csv", bytes(SSA_HEADERS.join(";") + '\n"tronqué'))).rejects.toThrow(
      /CSV SSA invalide/,
    );
    await expect(exporter.read("flux.json", bytes("{}"))).rejects.toThrow(/Format SSA/);
    await expect(exporter.read("flux.csv", bytes(""))).rejects.toThrow(/Fichier vide/);
    await expect(exporter.read("flux.xlsx", bytes("faux"))).rejects.toThrow(/Archive XLSX/);
    await expect(
      exporter.read("flux.xlsx", new Uint8Array(ssaWorkbookBytes({ name: "Glossaire", rows: [["Notes"]] })).buffer),
    ).rejects.toThrow(/Aucune feuille Excel/);
  });

  it("reads a real synthetic XLSX and rejects when two sheets both match", async () => {
    const intended = { name: "Flux SSA", rows: sheet };
    const harmless = { name: "Notes", rows: [["Glossaire"]] };
    const result = await exporter.read("flux.xlsx", new Uint8Array(ssaWorkbookBytes(harmless, intended)).buffer);
    expect(result.label).toBe("flux.xlsx / Flux SSA");
    expect(result.dataset).toEqual(dataset());
    await expect(
      exporter.read(
        "ambigu.xlsx",
        new Uint8Array(ssaWorkbookBytes(intended, { ...intended, name: "Autres flux SSA" })).buffer,
      ),
    ).rejects.toThrow(/Plusieurs feuilles Excel/);
  });

  it("allows explicit credential-free HTTP project links only", () => {
    expect(normalizeSsaUrl("http://example.test/projet")).toBe("http://example.test/projet");
    for (const malicious of [
      "javascript:alert(1)",
      "//example.test",
      "https://un:secret@example.test/",
      "http://",
      "https://a.test/avec espace",
      "https://a.test\\autre",
    ]) {
      expect(normalizeSsaUrl(malicious)).toBe("");
    }
  });
});

describe("versioned SSA snapshot content", () => {
  it("round-trips normalized systems, directed flows, states and warnings without duplicating the graph", () => {
    const original = dataset();
    const snapshot = ssaSnapshot(original);
    expect(snapshot).not.toHaveProperty("graph");
    expect(restoreSsaSnapshot(snapshot, normalizeSsaUrl)).toEqual(original);
  });

  it("restores a pre-existing snapshot keyed by codes without rewriting its links", () => {
    const snapshot = {
      systems: [
        { id: "technical:01", name: "", code: "01", patrimoine: "", projectUrl: "" },
        { id: "technical:02", name: "SSA Cible", code: "02", patrimoine: "", projectUrl: "" },
      ],
      links: [{ id: "ssa-flow-2", name: "Flux existant", source: "technical:01", target: "technical:02", state: "" }],
      warnings: [],
    };
    const restored = restoreSsaSnapshot(snapshot, normalizeSsaUrl);
    expect(restored?.graph.components.map(({ name }) => name)).toEqual(["01", "SSA Cible"]);
    expect(restored && ssaSnapshot(restored)).toEqual(snapshot);
  });

  it("rejects tampered systems, unsafe URLs and invalid endpoints during restore", () => {
    const original = dataset();
    const snapshot = ssaSnapshot(original);
    const first = snapshot.systems[0]!;
    const link = snapshot.links[0]!;
    for (const damaged of [
      null,
      { ...snapshot, warnings: [null] },
      { ...snapshot, links: [null] },
      { ...snapshot, systems: [first, first] },
      { ...snapshot, systems: [{ ...first, projectUrl: "data:text/html,test" }] },
      { ...snapshot, systems: [{ ...first, name: "" }] },
      { ...snapshot, systems: [...snapshot.systems, { ...first, id: "technical:unused", code: "unused" }] },
      { ...snapshot, links: [{ ...link, id: "fake" }] },
      { ...snapshot, links: [{ ...link, source: "technical:nonexistent" }] },
      { ...snapshot, links: [{ ...link, target: "technical:nonexistent" }] },
      { ...snapshot, links: [link, link] },
    ])
      expect(restoreSsaSnapshot(damaged, normalizeSsaUrl)).toBeNull();
  });
});

it("rejects normalized snapshots beyond the retention budget", () => {
  const snapshot = ssaSnapshot(dataset());
  expect(fitsSsaSnapshot(snapshot)).toBe(true);
  expect(fitsSsaSnapshot({ ...snapshot, systems: Array(1_000_001) })).toBe(false);
  const large = "x".repeat(60_000_000);
  const oversize = { ...snapshot, systems: [{ ...snapshot.systems[0]!, name: large, patrimoine: large }] };
  expect(fitsSsaSnapshot(oversize)).toBe(false);
  expect(restoreSsaSnapshot(oversize, normalizeSsaUrl)).toBeNull();
});
