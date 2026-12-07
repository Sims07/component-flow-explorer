import { buildGraph } from "../domain/graph";
import { summarize } from "./summary";

export function demoSummary() {
  const a = { name: "Portail fictif", technicalName: "DEMO_A" };
  const b = { name: "Service fictif", technicalName: "DEMO_B" };
  return summarize(
    buildGraph([
      { id: "demo-1", name: "Appel fictif", caller: a, callee: b, exchange: "S" },
      { id: "demo-2", name: "Événement fictif", caller: b, callee: a, exchange: "A" },
    ]),
  );
}
