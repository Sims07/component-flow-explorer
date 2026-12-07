import { demoSummary } from "./flow-exploration/api";

const summary = demoSummary();
const target = document.querySelector("#summary");
if (!target) throw new Error("Missing summary element.");
target.textContent = `${summary.components} composants · ${summary.flows} flux · ${summary.synchronous} synchrone · ${summary.asynchronous} asynchrone`;
