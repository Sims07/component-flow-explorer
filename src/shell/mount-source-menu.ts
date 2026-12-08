type SourceKind = "technical" | "ssa";

export function mountSourceMenu(doc: Document) {
  function control<E extends HTMLElement>(id: string, type: { new (): E }): E {
    const node = doc.getElementById(id);
    if (!(node instanceof type)) throw new Error("Missing source menu control: " + id);
    return node;
  }
  const sources = control("sources", HTMLDetailsElement);
  const trigger = control("sources-trigger", HTMLElement);
  const starter = control("source-start", HTMLElement);
  const start = control("source-start-button", HTMLButtonElement);
  const count = control("source-count", HTMLElement);
  const loaded = new Set<SourceKind>();

  start.onclick = () => {
    sources.open = true;
    trigger.focus();
  };
  doc.addEventListener("click", (event) => {
    if (event.target instanceof Node && !sources.contains(event.target) && !start.contains(event.target))
      sources.open = false;
  });
  sources.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !sources.open) return;
    sources.open = false;
    trigger.focus();
    event.stopPropagation();
  });

  function showSource(kind: SourceKind, label: string | null) {
    if (label === null) loaded.delete(kind);
    else loaded.add(kind);
    count.hidden = loaded.size === 0;
    count.textContent = "(" + loaded.size + ")";
    starter.hidden = loaded.size > 0;
    control(kind + "-source-label", HTMLElement).textContent =
      label ?? (kind === "technical" ? "Aucun fichier chargé · aperçu fictif" : "Aucun fichier chargé");
    control(kind + "-source-action", HTMLElement).textContent = label === null ? "Importer" : "Remplacer";
  }

  return { showSource };
}
