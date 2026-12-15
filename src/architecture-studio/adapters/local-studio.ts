import { readStudioBoard } from "../domain/studio";
import type { StudioDocument, StudioWorkspace, StudioWorkspaceStore } from "../ports/studio-workspace";

export const STUDIO_DOCUMENT_LIMIT = 40;
const MAX_SIZE = 3_000_000;

export function createLocalStudio(storage: () => Storage, scope: string): StudioWorkspaceStore {
  const key = "component-flow-explorer:" + scope + ":studio:v1";
  return {
    load() {
      const raw = storage().getItem(key);
      if (raw === null) return null;
      if (raw.length > MAX_SIZE) throw new Error("Les schémas mémorisés sont trop volumineux.");
      const record: unknown = JSON.parse(raw);
      if (
        !record ||
        typeof record !== "object" ||
        !("version" in record) ||
        record.version !== 1 ||
        !("documents" in record) ||
        !Array.isArray(record.documents) ||
        record.documents.length > STUDIO_DOCUMENT_LIMIT ||
        !("activeId" in record) ||
        typeof record.activeId !== "string"
      )
        throw new Error("Les schémas mémorisés n’ont pas pu être lus.");
      const documents: StudioDocument[] = [];
      const ids = new Set<string>();
      for (const draft of record.documents as unknown[]) {
        if (
          !draft ||
          typeof draft !== "object" ||
          !("id" in draft) ||
          typeof draft.id !== "string" ||
          !draft.id ||
          draft.id.length > 100 ||
          ids.has(draft.id) ||
          !("board" in draft)
        )
          throw new Error("Un schéma mémorisé n’a pas pu être lu.");
        const board = readStudioBoard(JSON.stringify(draft.board));
        if (!board) throw new Error("Un schéma mémorisé n’a pas pu être lu.");
        documents.push({ id: draft.id, board });
        ids.add(draft.id);
      }
      if (!ids.has(record.activeId)) throw new Error("Le schéma actif n’a pas pu être retrouvé.");
      return { activeId: record.activeId, documents };
    },
    save(workspace: StudioWorkspace) {
      const serialized = JSON.stringify({ version: 1, ...workspace });
      if (serialized.length > MAX_SIZE) throw new Error("Les schémas sont trop volumineux pour être mémorisés.");
      storage().setItem(key, serialized);
    },
  };
}
