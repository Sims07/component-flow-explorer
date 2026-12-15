import { decodeArchitectureRules } from "../domain/architecture-rules";
import type { ArchitectureProfileStore } from "../ports/architecture-profile";

export function createLocalArchitectureProfile(getStorage: () => Storage, scope: string): ArchitectureProfileStore {
  const key = `component-flow-explorer:${scope}:architecture-rules:v1`;
  return {
    load() {
      const raw = getStorage().getItem(key);
      return raw === null ? [] : decodeArchitectureRules(JSON.parse(raw));
    },
    save(rules) {
      getStorage().setItem(key, JSON.stringify(decodeArchitectureRules(rules)));
    },
  };
}
