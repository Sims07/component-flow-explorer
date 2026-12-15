import type { ArchitectureProfile } from "../domain/architecture-rules";

export interface ArchitectureProfileStore {
  load(): ArchitectureProfile;
  save(profile: ArchitectureProfile): void;
}
