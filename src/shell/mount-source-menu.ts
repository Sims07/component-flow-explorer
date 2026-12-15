type SourceKind = "technical" | "ssa" | "lineage";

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
  const version = control("version-menu", HTMLDetailsElement);
  const versionTrigger = control("version-trigger", HTMLElement);
  const menus = [
    [sources, trigger],
    [version, versionTrigger],
  ] as const;
  for (const [disclosure] of menus) {
    doc.addEventListener("click", (event) => {
      if (!(event.target instanceof Node) || disclosure.contains(event.target)) return;
      if (disclosure !== sources || !start.contains(event.target)) disclosure.open = false;
    });
    disclosure.addEventListener("toggle", () => {
      if (disclosure.open) {
        for (const [other] of menus) if (other !== disclosure) other.open = false;
      }
    });
  }
  doc.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.key !== "Escape") return;
    const active = menus.find(([disclosure]) => disclosure.open);
    if (!active) return;
    const [disclosure, summary] = active;
    disclosure.open = false;
    summary.focus();
    event.preventDefault();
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
