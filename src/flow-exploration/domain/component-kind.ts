import type { Endpoint } from "./model";

export type ComponentKind = "front" | "service" | "eip" | "topic" | "database" | "generic";

export const componentKinds = {
  "Front / interface": "front",
  "API / service": "service",
  EIP: "eip",
  Topic: "topic",
  "Base de données": "database",
  Application: "generic",
  Middleware: "generic",
  "Système externe": "generic",
  "Batch / traitement": "generic",
  Autre: "generic",
} as const satisfies Record<string, ComponentKind>;

export type ComponentOverride = keyof typeof componentKinds;

export const kindLabels: Record<ComponentKind, string> = {
  front: "Front / interface",
  service: "API / service",
  eip: "EIP",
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
  if (words.some((word) => ["front", "frontend", "ihm", "ui", "portail"].includes(word))) return "front";
  if (words.some((word) => ["api", "service", "services", "microservice"].includes(word))) return "service";
  return "generic";
}

export function classifyComponent(endpoint: Endpoint, override?: ComponentOverride): ComponentKind {
  if (override) return componentKinds[override];
  const technical = detect(endpoint.technicalName);
  return technical === "generic" ? detect(endpoint.name) : technical;
}
