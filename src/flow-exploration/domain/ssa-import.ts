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
    if (!["source", "target"].every((field) => Object.hasOwn(columns, field))) continue;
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

function nameId(name: string): string {
  return componentId({ name, technicalName: "" });
}

function legacyId(code: string): string {
  return componentId({ name: "", technicalName: code });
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
  const endpoints = new Map(
    systems.map(({ id, code, name }) => [
      id,
      { name: name || code, technicalName: id.startsWith("technical:") ? code : "" },
    ]),
  );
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

type MetadataField = "code" | "patrimoine" | "projectUrl";
type Values = Record<MetadataField, Set<string>>;

export function importSsaMatrix(matrix: SsaMatrix, normalizeUrl: SsaUrlNormalizer): SsaDataset {
  const header = findSsaHeader(matrix);
  if (!header) throw new Error("En-têtes SSA introuvables : Émetteur et Récepteur sont requis.");
  const byName = new Map<string, Values>();
  const links: Link[] = [];
  let missingNames = 0;
  let invalidUrls = 0;
  function collect(name: string, code: SsaCell | undefined, patrimoine: string, projectUrl: string) {
    const values = byName.get(name) ?? {
      code: new Set<string>(),
      patrimoine: new Set<string>(),
      projectUrl: new Set<string>(),
    };
    if (typeof code === "string" && code.trim()) values.code.add(code.trim());
    if (patrimoine) values.patrimoine.add(patrimoine);
    if (projectUrl) {
      const normalized = normalizeUrl(projectUrl);
      if (normalized) values.projectUrl.add(normalized);
      else invalidUrls++;
    }
    byName.set(name, values);
  }
  for (let index = header.index + 1; index < matrix.length; index++) {
    const row = matrix[index]!;
    if (!row.some((cell) => text(cell))) continue;
    const field = (key: Field) => {
      const position = header.columns[key];
      return position === undefined ? undefined : row[position];
    };
    const label = (key: "source" | "target") => {
      const value = field(key);
      return typeof value === "string" ? value.trim() : "";
    };
    const source = label("source");
    const target = label("target");
    if (!source || !target) {
      missingNames++;
      continue;
    }
    collect(source, field("sourceCode"), text(field("sourcePatrimoine")), text(field("sourceUrl")));
    collect(target, field("targetCode"), text(field("targetPatrimoine")), text(field("targetUrl")));
    links.push({
      id: "ssa-flow-" + (index + 1),
      name: text(field("name")),
      source: nameId(source),
      target: nameId(target),
      state: text(field("state")),
    });
  }
  if (!links.length) throw new Error("Aucun flux SSA exploitable. Les noms Émetteur et Récepteur sont requis.");
  const warnings: string[] = [];
  if (missingNames)
    warnings.push("Lignes ignorées (nom Émetteur ou Récepteur absent ou non textuel) : " + missingNames + ".");
  if (invalidUrls)
    warnings.push("URL de projet non valides ignorées (HTTP ou HTTPS uniquement) : " + invalidUrls + ".");
  let conflicts = 0;
  const systems: SsaSystem[] = [];
  for (const [name, values] of byName) {
    const unique = (key: MetadataField) => {
      const choices = values[key];
      if (choices.size > 1) conflicts++;
      return choices.size === 1 ? [...choices][0]! : "";
    };
    systems.push({
      id: nameId(name),
      code: unique("code"),
      name,
      patrimoine: unique("patrimoine"),
      projectUrl: unique("projectUrl"),
    });
  }
  if (conflicts) warnings.push(conflicts + " champs contradictoires pour un même nom SSA laissés vides.");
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
      code.trim() !== code ||
      identities.has(id) ||
      !bounded(name) ||
      name.trim() !== name ||
      !((name && id === nameId(name)) || (code && id === legacyId(code))) ||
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
