import type { LineageDataset } from "../flow-exploration/domain/lineage";
import type { LastLineageImportStore, LineageFileImporter } from "../flow-exploration/ports/lineage-io";
import { status } from "../shared/ui/design-system/controls";

export function mountLineageSource(
  doc: Document,
  importer: LineageFileImporter,
  store: LastLineageImportStore,
  onDataset: (dataset: LineageDataset, imported: boolean) => void,
  onSource: (label: string) => void,
): void {
  const file = doc.querySelector<HTMLInputElement>("#lineage-file");
  const clear = doc.querySelector<HTMLButtonElement>("#lineage-clear");
  const cancel = doc.querySelector<HTMLButtonElement>("#lineage-cancel");
  const progress = doc.querySelector<HTMLProgressElement>("#lineage-import-progress");
  const notice = doc.getElementById("lineage-source-status");
  if (!file || !clear || !cancel || !progress || !notice) throw new Error("Missing lineage import controls.");
  const ui = { file, clear, cancel, progress, notice };
  let saved = false;
  let operation = 0;
  let busy = false;

  function show(message = "", error = false) {
    status(ui.notice, message, error);
    ui.notice.hidden = !message;
  }

  function controls(active: boolean, reading = false) {
    busy = active;
    ui.file.disabled = active;
    ui.clear.hidden = !saved;
    ui.clear.disabled = active || !saved;
    ui.cancel.hidden = ui.cancel.disabled = !reading;
    ui.progress.hidden = !reading;
  }

  async function restore() {
    controls(true);
    try {
      const previous = await store.load();
      if (previous) {
        saved = true;
        onDataset(previous.dataset, false);
        onSource(previous.label);
      }
    } catch {
      saved = true;
      show("Impossible de restaurer le référentiel. Importe à nouveau le fichier ou efface sa copie locale.", true);
    } finally {
      controls(false);
    }
  }

  async function read(selected: File) {
    const ticket = ++operation;
    controls(true, true);
    show("Lecture du référentiel SSA / CO / CL…");
    try {
      if (selected.size > 80_000_000) throw new Error("Fichier supérieur à 80 Mo.");
      // Let the browser display feedback before reading the imported file.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (ticket !== operation) return;
      const bytes = await selected.arrayBuffer();
      if (ticket !== operation) return;
      const result = await importer.read(bytes, selected.name);
      if (ticket !== operation) return;
      onDataset(result.dataset, true);
      onSource(result.label);
      controls(true);
      try {
        await store.save(result.label, result.matrix);
        saved = true;
        show();
      } catch {
        show("Référentiel chargé, mais la copie locale n’a pas pu être enregistrée.", true);
      }
    } catch (error) {
      if (ticket === operation)
        show(
          "Import du référentiel impossible : " +
            (error instanceof Error ? error.message : "format non reconnu") +
            " · Jeu précédent conservé.",
          true,
        );
    } finally {
      if (ticket === operation) {
        ui.file.value = "";
        controls(false);
      }
    }
  }

  ui.file.onchange = () => {
    const selected = ui.file.files?.[0];
    if (selected && !busy) void read(selected);
  };
  ui.cancel.onclick = () => {
    operation++;
    ui.file.value = "";
    controls(false);
    show("Import du référentiel annulé · Jeu précédent conservé.");
  };
  ui.clear.onclick = async () => {
    if (busy || !saved) return;
    controls(true);
    try {
      await store.clear();
      saved = false;
      show("Copie locale du référentiel effacée. La vue actuelle ne change pas.");
    } catch {
      show("Impossible d’effacer la copie locale du référentiel.", true);
    } finally {
      controls(false);
    }
  };
  void restore();
}
