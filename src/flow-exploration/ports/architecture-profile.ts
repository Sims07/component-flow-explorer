import type { ArchitectureRule } from "../domain/architecture-rules";

export interface ArchitectureProfileStore {
  load(): readonly ArchitectureRule[];
  save(rules: readonly ArchitectureRule[]): void;
}
