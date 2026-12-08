import type { LastSsaImportStore, SsaFileImporter } from "../flow-exploration/ports/ssa-io";
import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import { status } from "../shared/ui/design-system/controls";

export function mountSsaSource(
  doc: Document,
  importer: SsaFileImporter,
  store: LastSsaImportStore,
  onDataset: (dataset: SsaDataset, imported: boolean) => void,
  onSource?: (label: string) => void,
): void {
  const file = doc.querySelector<HTMLInputElement>("#ssa-file");
  const cancel = doc.querySelector<HTMLButtonElement>("#ssa-cancel");
  const clear = doc.querySelector<HTMLButtonElement>("#ssa-clear");
  const progress = doc.querySelector<HTMLProgressElement>("#ssa-import-progress");
  const notice = doc.getElementById("ssa-source-status");
  if (!file || !cancel || !clear || !progress || !notice) throw new Error("Missing SSA import controls.");
  const controls = { file, cancel, clear, progress, notice };
  let operation = 0;
  let stored = false;
  let loading = false;
  let restoring = true;
  let persist = Promise.resolve();
  let pending = 0;

  function report(message: string, error = false) {
    controls.notice.hidden = false;
    status(controls.notice, message, error);
  }
  function updateControls() {
    controls.cancel.hidden = !loading;
    controls.cancel.disabled = !loading;
    controls.progress.hidden = !loading;
    controls.file.disabled = loading || restoring;
    controls.clear.hidden = !stored;
    controls.clear.disabled = loading || restoring || pending > 0;
  }
  function afterPaint(): Promise<void> {
    return new Promise((resolve) => {
      const fallback = setTimeout(resolve, 100);
      doc.defaultView?.requestAnimationFrame(() =>
        doc.defaultView?.requestAnimationFrame(() => {
          clearTimeout(fallback);
          resolve();
        }),
      );
    });
  }
  function enqueue(task: () => Promise<void>, error: string) {
    const generation = operation;
    pending++;
    updateControls();
    persist = persist
      .then(task)
      .catch(() => {
        if (generation === operation) report(error, true);
      })
      .finally(() => {
        pending--;
        updateControls();
      });
  }
  async function restore() {
    const ticket = operation;
    try {
      const previous = await store.load();
      if (ticket !== operation) return;
      if (!previous) {
        controls.notice.hidden = true;
        return;
      }
      stored = true;
      onDataset(previous.dataset, false);
      onSource?.(previous.label);
      if (previous.dataset.warnings.length)
        console.log("[SSA] Avertissements de l’import restauré :", previous.dataset.warnings.length);
      controls.notice.hidden = true;
    } catch {
      if (ticket !== operation) return;
      stored = true;
      report("Impossible de restaurer les échanges SSA. Importe un fichier ou efface la copie locale.", true);
    } finally {
      restoring = false;
      updateControls();
    }
  }
  async function load(selected: File) {
    const ticket = ++operation;
    loading = true;
    updateControls();
    report("Lecture des échanges SSA…");
    try {
      if (selected.size > 80_000_000) throw new Error("Fichier supérieur à 80 Mo.");
      await afterPaint();
      if (ticket !== operation) return;
      const bytes = await selected.arrayBuffer();
      if (ticket !== operation) return;
      const result = await importer.read(selected.name, bytes);
      if (ticket !== operation) return;
      report("Construction de la cartographie SSA…");
      await afterPaint();
      if (ticket !== operation) return;
      onDataset(result.dataset, true);
      onSource?.(result.label);
      // The importer supplies aggregate validation messages, never cell values.
      if (result.dataset.warnings.length) console.log("[SSA] Avertissements d’import :", ...result.dataset.warnings);
      report("Mémorisation locale…");
      enqueue(async () => {
        await store.save(result);
        stored = true;
        if (ticket === operation) controls.notice.hidden = true;
      }, "Échanges SSA chargés, mais la copie locale n’a pas pu être remplacée.");
    } catch (error) {
      if (ticket === operation)
        report(
          "Import SSA impossible : " +
            (error instanceof Error ? error.message : "format non reconnu") +
            " · Jeu précédent conservé.",
          true,
        );
    } finally {
      if (ticket === operation) {
        loading = false;
        controls.file.value = "";
        updateControls();
      }
    }
  }
  controls.file.onchange = () => {
    const selected = controls.file.files?.[0];
    if (selected && !loading && !restoring) void load(selected);
  };
  controls.cancel.onclick = () => {
    operation++;
    loading = false;
    controls.file.value = "";
    updateControls();
    report("Import SSA annulé · Jeu précédent conservé.");
  };
  controls.clear.onclick = () => {
    if (!stored || pending || loading) return;
    const generation = ++operation;
    enqueue(async () => {
      await store.clear();
      stored = false;
      if (generation === operation) report("Import SSA mémorisé effacé. La vue actuelle ne change pas.");
    }, "Impossible d’effacer l’import SSA mémorisé.");
  };
  updateControls();
  report("Recherche du dernier import SSA…");
  void restore();
}
