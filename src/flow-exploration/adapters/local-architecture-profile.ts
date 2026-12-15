import {
  decodeArchitectureRules,
  decodeArchitectureProfile,
  defaultArchitectureGrid,
} from "../domain/architecture-rules";
import type { ArchitectureProfileStore } from "../ports/architecture-profile";

export function createLocalArchitectureProfile(getStorage: () => Storage, scope: string): ArchitectureProfileStore {
  const key = `component-flow-explorer:${scope}:architecture-rules`;
  return {
    load() {
      const storage = getStorage();
      const raw = storage.getItem(key + ":v2");
      if (raw !== null) return decodeArchitectureProfile(JSON.parse(raw));
      const legacy = storage.getItem(key + ":v1");
      return { ...defaultArchitectureGrid, rules: legacy === null ? [] : decodeArchitectureRules(JSON.parse(legacy)) };
    },
    save(profile) {
      getStorage().setItem(key + ":v2", JSON.stringify(decodeArchitectureProfile(profile)));
    },
  };
}
