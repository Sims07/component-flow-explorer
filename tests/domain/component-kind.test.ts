import { expect, it } from "vitest";
import { classifyComponent } from "../../src/flow-exploration/domain/component-kind";

it.each([
  ["ordersTopic", "topic"],
  ["commande-TOPIC-v2", "topic"],
  ["CRM_BDD", "database"],
  ["Base de données commandes", "database"],
  ["EIP-routeur", "eip"],
  ["Enterprise Integration Pattern", "eip"],
  ["Portail_BFF", "bff"],
  ["bffCommandes", "bff"],
  ["CommandesBFF", "bff"],
  ["Backend for Frontend", "bff"],
  ["Bffusion", "generic"],
  ["ServiceBatch", "batch"],
  ["BATCHs-de-nuit", "batch"],
  ["Batching", "generic"],
  ["FrontOffice", "front"],
  ["Portail citoyens", "front"],
  ["API-payments", "service"],
  ["InvoiceService", "service"],
  ["frontière de périmètre", "generic"],
] as const)("classifies the technical or readable name %s as %s", (name, kind) => {
  expect(classifyComponent({ name: name + " - Module", technicalName: "" })).toBe(kind);
  expect(classifyComponent({ name: "Facturation - Module", technicalName: name })).toBe(kind);
});

it("uses the technical identifier first and supports temporary manual overrides", () => {
  const component = { name: "Service de paiement - Module", technicalName: "ORDERS_TOPIC" };
  expect(classifyComponent(component)).toBe("topic");
  expect(classifyComponent(component, "Base de données")).toBe("database");
  expect(classifyComponent(component, "Autre")).toBe("generic");
});

it("lets an explicit readable BFF refine a generic API without overriding specialized technical names", () => {
  expect(classifyComponent({ name: "Commandes BFF - Module", technicalName: "OrdersAPI" })).toBe("bff");
  expect(classifyComponent({ name: "Commandes BFF - Module", technicalName: "OrdersTopic" })).toBe("topic");
  expect(
    classifyComponent({ name: "Facturation - Module", technicalName: "OrdersAPI" }, "Backend for Frontend (BFF)"),
  ).toBe("bff");
});

it("uses the nonempty readable label for actors, even when the technical name looks like a service", () => {
  expect(classifyComponent({ name: " Service instructeur ", technicalName: "ServiceAPI" })).toBe("actor");
  expect(classifyComponent({ name: "Équipe – Nord", technicalName: "" })).toBe("generic");
  expect(classifyComponent({ name: "   ", technicalName: "ServiceAPI" })).toBe("service");
  expect(classifyComponent({ name: "Équipe démo", technicalName: "" }, "API / service")).toBe("service");
});

it("recognizes the Ext_SI prefix in either name, before the actor rule and regardless of dashes", () => {
  expect(classifyComponent({ name: " Ext_SI-Partenaire", technicalName: "ServiceAPI" })).toBe("external-actor");
  expect(classifyComponent({ name: "Partenaire", technicalName: "ext_siHub" })).toBe("external-actor");
  expect(classifyComponent({ name: "Application - Ext_SI", technicalName: "" })).toBe("generic");
  expect(classifyComponent({ name: "Ext_SI-Partenaire", technicalName: "" }, "Acteur")).toBe("actor");
});

it("recognizes the explicit AM Gateway expression before the dashless actor convention", () => {
  expect(classifyComponent({ name: "Gravity AM Gateway", technicalName: "IdentityService" })).toBe("am-gateway");
  expect(classifyComponent({ name: "Identités - Proxy", technicalName: "Gravity am   gateway" })).toBe("am-gateway");
  expect(classifyComponent({ name: "SIAM Gateway", technicalName: "" })).toBe("actor");
  expect(classifyComponent({ name: "Ext_SI Gravity AM Gateway", technicalName: "" })).toBe("external-actor");
});

it("recognizes the DESIR marker in either name without treating partial words as an ESB", () => {
  expect(classifyComponent({ name: "DEMO_DESIR--Passerelle", technicalName: "TransitAPI" })).toBe("esb");
  expect(classifyComponent({ name: "Passerelle", technicalName: "DEMO_Désir-Transit" })).toBe("esb");
  expect(classifyComponent({ name: "Service - Désirable", technicalName: "UNDESIRABLE" })).toBe("service");
  expect(classifyComponent({ name: "Ext_SI_DESIR--Partenaire", technicalName: "" })).toBe("external-actor");
  expect(classifyComponent({ name: "DESIR - Module", technicalName: "" }, "API / service")).toBe("service");
});
