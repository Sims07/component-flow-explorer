import { headerKey } from "./flow-import";
import { buildGraph } from "./graph";
import { componentId } from "./model";
import type { DependencyGraph } from "./model";

export interface SsaSystem {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly patrimoine: string;
  readonly projectUrl: string;
}

export interface SsaDataset {
  readonly graph: DependencyGraph;
  readonly systems: readonly SsaSystem[];
  readonly states: ReadonlyMap<string, string>;
  readonly warnings: readonly string[];
}

export type SsaCell = string | number | boolean | Date | null;
export type SsaMatrix = readonly (readonly SsaCell[])[];
export type SsaUrlNormalizer = (value: string) => string;

export const SSA_HEADERS = [
  "Nom",
  "Etat",
  "Emetteur",
  "Code SSA Emetteur",
  "Patrimoine Emetteur",
  "Url site projet de l'Emetteur",
  "Récepteur",
  "Code SSA Récepteur",
  "Patrimoine Récepteur",
  "Url site projet du Récepteur",
] as const;

const fields = [
  "name",
  "state",
  "source",
  "sourceCode",
  "sourcePatrimoine",
  "sourceUrl",
  "target",
  "targetCode",
  "targetPatrimoine",
  "targetUrl",
] as const;
type Field = (typeof fields)[number];
type Positions = Partial<Record<Field, number>>;
const headers = new Map(SSA_HEADERS.map((header, index) => [headerKey(header), fields[index]!]));
for (const [label, field] of [
  ["Url site projet Emetteur", "sourceUrl"],
  ["Url site projet de l Emetteur", "sourceUrl"],
  ["Url site projet Récepteur", "targetUrl"],
  ["Url site projet de Récepteur", "targetUrl"],
] as const)
  headers.set(headerKey(label), field);

export function findSsaHeader(matrix: SsaMatrix): { index: number; columns: Positions } | null {
  let result: { index: number; columns: Positions } | null = null;
  for (const [index, row] of matrix.slice(0, 30).entries()) {
    const columns: Positions = {};
    let duplicate = false;
    for (const [position, value] of row.entries()) {
      if (typeof value !== "string") continue;
      const field = headers.get(headerKey(value));
      if (!field) continue;
      if (columns[field] !== undefined) duplicate = true;
      else columns[field] = position;
    }
    if (!["source", "sourceCode", "target", "targetCode"].every((field) => Object.hasOwn(columns, field))) continue;
    if (duplicate) throw new Error("Plusieurs colonnes SSA portent le même nom.");
    if (result) throw new Error("Plusieurs lignes d’en-têtes SSA possibles.");
    result = { index, columns };
  }
  return result;
}

function text(value: SsaCell | undefined): string {
  return value === undefined || value === null
    ? ""
    : value instanceof Date
      ? value.toISOString()
      : String(value).trim();
}

function systemId(code: string): string {
  return componentId({ technicalName: code, name: "" });
}

type Link = { id: string; name: string; source: string; target: string; state: string };

interface SsaSnapshot {
  readonly systems: readonly SsaSystem[];
  readonly links: readonly Link[];
  readonly warnings: readonly string[];
}

const MAX_COUNT = 1_000_000;
const MAX_CHARACTERS = 100_000_000;

function assemble(systems: readonly SsaSystem[], links: readonly Link[], warnings: readonly string[]): SsaDataset {
  const endpoints = new Map(systems.map(({ id, code, name }) => [id, { name: name || code, technicalName: code }]));
  const graph = buildGraph(
    links.map(({ id, name, source, target }) => {
      const caller = endpoints.get(source);
      const callee = endpoints.get(target);
      if (!caller || !callee) throw new Error("Flux SSA sans système correspondant.");
      return { id, name, caller, callee, exchange: "" };
    }),
  );
  return { graph, systems, states: new Map(links.map(({ id, state }) => [id, state])), warnings };
}

type MetadataField = "name" | "patrimoine" | "projectUrl";
type Values = Record<MetadataField, Set<string>>;

export function importSsaMatrix(matrix: SsaMatrix, normalizeUrl: SsaUrlNormalizer): SsaDataset {
  const header = findSsaHeader(matrix);
  if (!header)
    throw new Error(
      "En-têtes SSA introuvables : Émetteur, Code SSA Émetteur, Récepteur et Code SSA Récepteur sont requis.",
    );
  const byCode = new Map<string, Values>();
  const links: Link[] = [];
  let missingCodes = 0;
  let nonTextCodes = 0;
  let invalidUrls = 0;
  function collect(code: string, name: string, patrimoine: string, projectUrl: string) {
    const values = byCode.get(code) ?? {
      name: new Set<string>(),
      patrimoine: new Set<string>(),
      projectUrl: new Set<string>(),
    };
    if (name) values.name.add(name);
    if (patrimoine) values.patrimoine.add(patrimoine);
    if (projectUrl) {
      const normalized = normalizeUrl(projectUrl);
      if (normalized) values.projectUrl.add(normalized);
      else invalidUrls++;
    }
    byCode.set(code, values);
  }
  for (let index = header.index + 1; index < matrix.length; index++) {
    const row = matrix[index]!;
    if (!row.some((cell) => text(cell))) continue;
    const field = (key: Field) => {
      const position = header.columns[key];
      return position === undefined ? undefined : row[position];
    };
    const sourceCell = field("sourceCode");
    const targetCell = field("targetCode");
    if (!text(sourceCell) || !text(targetCell)) {
      missingCodes++;
      continue;
    }
    if (typeof sourceCell !== "string" || typeof targetCell !== "string") {
      nonTextCodes++;
      continue;
    }
    const source = sourceCell.trim();
    const target = targetCell.trim();
    collect(source, text(field("source")), text(field("sourcePatrimoine")), text(field("sourceUrl")));
    collect(target, text(field("target")), text(field("targetPatrimoine")), text(field("targetUrl")));
    links.push({
      id: "ssa-flow-" + (index + 1),
      name: text(field("name")),
      source: systemId(source),
      target: systemId(target),
      state: text(field("state")),
    });
  }
  if (!links.length)
    throw new Error("Aucun flux SSA exploitable. Les deux codes SSA sont requis et doivent être au format texte.");
  const warnings: string[] = [];
  if (missingCodes) warnings.push("Lignes ignorées (code SSA absent) : " + missingCodes + ".");
  if (nonTextCodes)
    warnings.push("Lignes ignorées (code SSA Excel non textuel ; utiliser le format texte) : " + nonTextCodes + ".");
  if (invalidUrls)
    warnings.push("URL de projet non valides ignorées (HTTP ou HTTPS uniquement) : " + invalidUrls + ".");
  let conflicts = 0;
  const systems: SsaSystem[] = [];
  for (const [code, values] of byCode) {
    const unique = (key: MetadataField) => {
      const choices = values[key];
      if (choices.size > 1) conflicts++;
      return choices.size === 1 ? [...choices][0]! : "";
    };
    systems.push({
      id: systemId(code),
      code,
      name: unique("name"),
      patrimoine: unique("patrimoine"),
      projectUrl: unique("projectUrl"),
    });
  }
  if (conflicts) warnings.push(conflicts + " champs contradictoires pour un même code SSA laissés vides.");
  return assemble(systems, links, warnings);
}

export function ssaSnapshot(dataset: SsaDataset): SsaSnapshot {
  return {
    systems: dataset.systems,
    links: dataset.graph.flows.map(({ id, name, source, target }) => ({
      id,
      name,
      source,
      target,
      state: dataset.states.get(id) ?? "",
    })),
    warnings: dataset.warnings,
  };
}

export function fitsSsaSnapshot(snapshot: SsaSnapshot): boolean {
  if (snapshot.systems.length > MAX_COUNT || snapshot.links.length > MAX_COUNT) return false;
  let characters = 0;
  for (const { id, code, name, patrimoine, projectUrl } of snapshot.systems)
    characters += id.length + code.length + name.length + patrimoine.length + projectUrl.length;
  for (const { id, name, source, target, state } of snapshot.links)
    characters += id.length + name.length + source.length + target.length + state.length;
  return characters <= MAX_CHARACTERS;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function restoreSsaSnapshot(value: unknown, normalizeUrl: SsaUrlNormalizer): SsaDataset | null {
  const data = record(value);
  if (
    !data ||
    !Array.isArray(data.systems) ||
    !data.systems.length ||
    data.systems.length > MAX_COUNT ||
    !Array.isArray(data.links) ||
    !data.links.length ||
    data.links.length > MAX_COUNT ||
    !Array.isArray(data.warnings) ||
    data.warnings.length > 4 ||
    !data.warnings.every((warning: unknown) => typeof warning === "string" && warning.length <= 256)
  )
    return null;
  let characters = 0;
  function bounded(text: unknown): text is string {
    if (typeof text !== "string") return false;
    characters += text.length;
    return characters <= MAX_CHARACTERS;
  }
  const systems: SsaSystem[] = [];
  const identities = new Set<string>();
  for (const candidate of data.systems) {
    const { id, code, name, patrimoine, projectUrl } = record(candidate) ?? {};
    if (
      !bounded(id) ||
      !bounded(code) ||
      !code ||
      code.trim() !== code ||
      id !== systemId(code) ||
      identities.has(id) ||
      !bounded(name) ||
      !bounded(patrimoine) ||
      !bounded(projectUrl) ||
      (projectUrl && normalizeUrl(projectUrl) !== projectUrl)
    )
      return null;
    identities.add(id);
    systems.push({ id, code, name, patrimoine, projectUrl });
  }
  const links: Link[] = [];
  const flowIds = new Set<string>();
  const inGraph = new Set<string>();
  for (const candidate of data.links) {
    const { id, name, source, target, state } = record(candidate) ?? {};
    if (
      !bounded(id) ||
      !/^ssa-flow-[1-9][0-9]{0,7}$/.test(id) ||
      flowIds.has(id) ||
      !bounded(name) ||
      !bounded(source) ||
      !identities.has(source) ||
      !bounded(target) ||
      !identities.has(target) ||
      !bounded(state)
    )
      return null;
    flowIds.add(id);
    inGraph.add(source);
    inGraph.add(target);
    links.push({ id, name, source, target, state });
  }
  if (inGraph.size !== identities.size) return null;
  return assemble(systems, links, data.warnings);
}
