import type { Endpoint } from "./model";

export type ComponentKind =
  | "actor"
  | "external-actor"
  | "front"
  | "bff"
  | "am-gateway"
  | "service"
  | "batch"
  | "eip"
  | "esb"
  | "topic"
  | "database"
  | "generic";

const architectureTiers: Record<ComponentKind, number> = {
  actor: 0,
  "external-actor": 0,
  front: 1,
  bff: 2,
  "am-gateway": 3,
  service: 4,
  batch: 4,
  eip: 4,
  esb: 4,
  generic: 4,
  topic: 5,
  database: 5,
};

export const architectureTierLabels = [
  "Acteurs",
  "Front",
  "BFF",
  "AM Gateway",
  "Services et intégration",
  "Données et événements",
] as const;

export function architectureTier(kind: ComponentKind): number {
  return architectureTiers[kind];
}

export const componentKinds = {
  Acteur: "actor",
  "Acteur externe": "external-actor",
  "Front / interface": "front",
  "Backend for Frontend (BFF)": "bff",
  "AM Gateway": "am-gateway",
  "API / service": "service",
  EIP: "eip",
  "DESIR (ESB)": "esb",
  Topic: "topic",
  "Base de données": "database",
  Application: "generic",
  Middleware: "generic",
  "Système externe": "external-actor",
  "Batch / traitement": "batch",
  Autre: "generic",
} as const satisfies Record<string, ComponentKind>;

export type ComponentOverride = keyof typeof componentKinds;

export const kindLabels: Record<ComponentKind, string> = {
  actor: "Acteur",
  "external-actor": "Acteur externe",
  front: "Front / interface",
  bff: "Backend for Frontend (BFF)",
  "am-gateway": "AM Gateway",
  service: "API / service",
  batch: "Batch / traitement",
  eip: "EIP",
  esb: "DESIR (ESB)",
  topic: "Topic",
  database: "Base de données",
  generic: "Non détecté",
};

function tokens(label: string): string[] {
  return label
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function detect(label: string): ComponentKind {
  const words = tokens(label);
  const all = words.join(" ");
  if (words.some((word) => word === "topic" || word === "topics")) return "topic";
  if (words.includes("bdd") || words.includes("database") || /\bbases? de donnees\b/.test(all)) return "database";
  if (words.includes("eip") || /\benterprise integration patterns?\b/.test(all)) return "eip";
  if (words.includes("bff") || /\bback ?end for front ?end\b/.test(all)) return "bff";
  if (
    words.some((word) => ["batch", "batchs", "batches"].includes(word)) ||
    /(?:^|[^a-z0-9])batch(?:s|es)?(?=$|[^a-z0-9])/i.test(label)
  )
    return "batch";
  if (words.some((word) => ["front", "frontend", "ihm", "ui", "portail"].includes(word))) return "front";
  if (words.some((word) => ["api", "service", "services", "microservice"].includes(word))) return "service";
  return "generic";
}

export function classifyComponent(endpoint: Endpoint, override?: ComponentOverride): ComponentKind {
  if (override) return componentKinds[override];
  const name = endpoint.name.trim();
  if ([name, endpoint.technicalName.trim()].some((value) => /^ext_si/i.test(value))) return "external-actor";
  if ([name, endpoint.technicalName].some((value) => /\bam\s+gateway\b/i.test(value))) return "am-gateway";
  if ([name, endpoint.technicalName].some((value) => tokens(value).includes("desir"))) return "esb";
  // This is a convention of the readable Appelant/Appelé columns, not a rule for technical IDs.
  if (name && !/[-\p{Dash_Punctuation}]/u.test(name)) return "actor";
  const technical = detect(endpoint.technicalName);
  if (
    technical === "topic" ||
    technical === "database" ||
    technical === "eip" ||
    technical === "bff" ||
    technical === "batch"
  )
    return technical;
  const displayed = detect(endpoint.name);
  return displayed === "bff" || displayed === "batch" || technical === "generic" ? displayed : technical;
}

export const internalArchitectureLabels = [
  "Acteurs",
  "Front",
  "BFF",
  "AM Gateway",
  "API et services",
  "EIP",
  "Événements (topics)",
  "Données",
] as const;

/** The dedicated Architecture view keeps the system perimeter separate from the internal tiers. */
export function internalArchitectureTier(kind: ComponentKind): number | undefined {
  switch (kind) {
    case "external-actor":
    case "esb":
    case "batch":
      return undefined;
    case "eip":
      return 5;
    case "topic":
      return 6;
    case "database":
      return 7;
    default:
      return architectureTier(kind);
  }
}
