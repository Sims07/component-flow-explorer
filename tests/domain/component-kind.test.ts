import { expect, it } from "vitest";
import { classifyComponent } from "../../src/flow-exploration/domain/component-kind";

it.each([
  ["ordersTopic", "topic"],
  ["commande-TOPIC-v2", "topic"],
  ["CRM_BDD", "database"],
  ["Base de données commandes", "database"],
  ["EIP-routeur", "eip"],
  ["Enterprise Integration Pattern", "eip"],
  ["FrontOffice", "front"],
  ["Portail citoyens", "front"],
  ["API-payments", "service"],
  ["InvoiceService", "service"],
  ["frontière de périmètre", "generic"],
] as const)("classifies the technical or readable name %s as %s", (name, kind) => {
  expect(classifyComponent({ name, technicalName: "" })).toBe(kind);
  expect(classifyComponent({ name: "Facturation", technicalName: name })).toBe(kind);
});

it("uses the technical identifier first and supports temporary manual overrides", () => {
  const component = { name: "Service de paiement", technicalName: "ORDERS_TOPIC" };
  expect(classifyComponent(component)).toBe("topic");
  expect(classifyComponent(component, "Base de données")).toBe("database");
  expect(classifyComponent(component, "Autre")).toBe("generic");
});
