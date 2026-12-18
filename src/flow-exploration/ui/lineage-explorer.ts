import { matchesSearchFields, searchTerms } from "../../shared/domain/text-search";
import { compositionDiagram, type CompositionNode } from "./lineage-diagram";
import { lineageCoKey, type LineageDataset, type LineageRow } from "../domain/lineage";
import { action, element, field, option, renderStats, status } from "../../shared/ui/design-system/controls";

type LineageView = "composition" | "usages" | "modules";
const labels: Readonly<Record<LineageView, string>> = {
  composition: "Composition SSA",
  usages: "Usages d’un CL",
  modules: "Modules de diffusion",
};
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const key = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ssaLabel = (row: LineageRow) => row.ssaName + (row.patrimoine ? " · " + row.patrimoine : "");
const ordered = <T>(items: readonly T[], name: (item: T) => string) =>
  [...items].sort((a, b) => collator.compare(name(a), name(b)));

function groupBy<T>(items: readonly T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = getKey(item);
    const previous = groups.get(id);
    if (previous) previous.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}
const unique = <T>(items: readonly T[], getKey: (item: T) => string) =>
  [...groupBy(items, getKey).values()].map((group) => group[0]!);

function facts(items: readonly (readonly [string, string])[]) {
  const list = element("dl");
  list.className = "lineage-facts";
  for (const [label, value] of items) {
    if (value) list.append(element("dt", label), element("dd", value));
  }
  return list;
}
function stateLabel(rows: readonly LineageRow[]) {
  return [...new Set(rows.map((row) => row.clState).filter(Boolean))].join(" · ");
}

export function mountLineageExplorer(container: HTMLElement, overview: HTMLElement, openSources: () => void) {
  const nav = element("nav");
  nav.className = "ds-views";
  nav.setAttribute("aria-label", "Vues du référentiel");
  const views = new Map<LineageView, HTMLButtonElement>();
  for (const view of ["composition", "usages", "modules"] as const) {
    const button = action(labels[view], () => switchView(view));
    views.set(view, button);
    nav.append(button);
  }
  const filters = element("div");
  filters.className = "ds-toolbar";
  const search = element("input");
  search.type = "search";
  const selection = element("select");
  const selectionField = field("Sous-système applicatif", selection);
  const selectionTitle = element("span");
  selectionField.replaceChildren(selectionTitle, selection);
  const hideDeprecated = element("input");
  hideDeprecated.type = "checkbox";
  const filter = element("label");
  filter.className = "ds-check";
  filter.append(hideDeprecated, " Masquer les CL dépréciés");
  filters.append(field("Rechercher dans la liste", search), selectionField, filter);
  const heading = element("h2");
  heading.tabIndex = -1;
  const panel = element("section");
  panel.className = "ds-panel lineage-panel";
  const empty = element("div");
  const diagnostic = element("p");
  const content = element("div");
  content.className = "lineage-stack";
  panel.append(heading, diagnostic, empty, filters, content);
  container.replaceChildren(nav, panel);
  const summary = element("div");
  summary.className = "ds-stats";
  summary.setAttribute("aria-label", "Indicateurs du référentiel");
  overview.replaceChildren(summary);
  let rows: readonly LineageRow[] = [];
  let skipped = 0;
  let mode: LineageView = "composition";
  let selected = "";
  let focusedCo = "";
  let loaded = false;
  let compositionMode: "diagram" | "tree" = "diagram";
  let diagramSelection = "";
  let diagramZoom = 1;
  let showExchanges = false;
  let exchanges: ((id: string) => HTMLElement) | undefined;
  let openComposer: ((id: string) => boolean) | undefined;
  let openSoftware: ((row: LineageRow) => void) | undefined;
  let bySsa = new Map<string, LineageRow[]>();
  let byCl = new Map<string, LineageRow[]>();
  let byModule = new Map<string, LineageRow[]>();

  function switchView(view: LineageView, id = "", coKey = "") {
    mode = view;
    focusedCo = coKey;
    diagramSelection = coKey ? JSON.stringify(["co", coKey]) : "";
    diagramZoom = 1;
    search.value = "";
    selected = id;
    render();
  }

  function toggleGroup(title: string, children: HTMLElement, open = false) {
    const detail = element("details");
    detail.className = "lineage-group";
    detail.open = open;
    detail.append(element("summary", title), children);
    return detail;
  }

  function compositionTree(ssa: readonly LineageRow[]) {
    const system = ssa[0]!;
    content.append(
      facts([
        ["Patrimoine", system.patrimoine],
        ["Définition", system.definition],
        ["Filière", system.filiere],
      ]),
    );
    const groups = groupBy(ssa, (row) => lineageCoKey(row.coName));
    const entries = ordered([...groups], ([, records]) => records[0]!.coName || "zz");
    for (const [coKey, records] of entries) {
      const list = element("ul");
      list.className = "lineage-list";
      const cls = ordered(
        [
          ...groupBy(
            records.filter((row) => row.clId),
            (row) => row.clId,
          ).values(),
        ],
        (cl) => cl[0]!.clName,
      );
      for (const cl of cls) {
        const first = cl[0]!;
        const row = element("li");
        const label = element("strong", first.clName || first.clId);
        const description = [stateLabel(cl), cl.some((item) => item.deprecated) ? "Déprécié" : ""]
          .filter(Boolean)
          .join(" · ");
        const meta = element("span", description);
        meta.className = "lineage-meta";
        row.append(
          label,
          meta,
          action("Voir les usages", () => switchView("usages", first.clId)),
        );
        if (openSoftware) row.append(action("Voir les flux", () => openSoftware?.(first)));
        list.append(row);
      }
      const title = records[0]!.coName || "CO non renseigné";
      if (!cls.length) {
        const item = element("li", "Aucun CL renseigné.");
        list.append(item);
      }
      content.append(
        toggleGroup(
          `${title} · ${cls.length} CL`,
          list,
          entries.length === 1 || (Boolean(focusedCo) && focusedCo === coKey),
        ),
      );
    }
  }

  function composition(ssa: readonly LineageRow[]) {
    const controls = element("div");
    controls.className = "ds-toolbar";
    const formats = element("div");
    formats.className = "ds-segment";
    formats.setAttribute("role", "group");
    formats.setAttribute("aria-label", "Représentation de la composition");
    controls.append(formats);
    for (const [format, label] of [
      ["diagram", "Schéma"],
      ["tree", "Arborescence"],
    ] as const) {
      const button = action(label, () => {
        compositionMode = format;
        render();
        content.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
      });
      button.setAttribute("aria-pressed", String(compositionMode === format));
      formats.append(button);
    }
    if (openComposer) controls.append(action("Ajouter au Composer", () => openComposer?.(ssa[0]!.ssaId)));
    if (exchanges && compositionMode === "diagram") {
      const toggle = element("input");
      toggle.type = "checkbox";
      toggle.checked = showExchanges;
      const label = element("label");
      label.className = "ds-check";
      label.append(toggle, " Afficher les échanges SSA");
      toggle.onchange = () => {
        showExchanges = toggle.checked;
        render();
        content.querySelector<HTMLInputElement>(".lineage-exchange-toggle input")?.focus();
      };
      label.classList.add("lineage-exchange-toggle");
      controls.append(label);
    }
    content.append(controls);
    if (compositionMode === "tree") {
      compositionTree(ssa);
      return;
    }
    const system = ssa[0]!;
    const recordsByNode = new Map<string, readonly LineageRow[]>([["ssa", ssa]]);
    const nodes = ordered(
      [...groupBy(ssa, (row) => lineageCoKey(row.coName))],
      ([, records]) => records[0]!.coName || "zz",
    );
    const groups: CompositionNode[] = nodes.map(([coKey, records]) => {
      const id = JSON.stringify(["co", coKey]);
      recordsByNode.set(id, records);
      const cls = ordered(
        [
          ...groupBy(
            records.filter((row) => row.clId),
            (row) => row.clId,
          ).values(),
        ],
        (cl) => cl[0]!.clName,
      );
      return {
        id,
        kind: "co",
        label: records[0]!.coName || "CO non renseigné",
        children: cls.map((cl) => {
          const first = cl[0]!;
          const clId = JSON.stringify(["cl", coKey, first.clId]);
          recordsByNode.set(clId, cl);
          return {
            id: clId,
            kind: "cl",
            label: first.clName || first.clId,
            deprecated: cl.some((row) => row.deprecated),
          };
        }),
      };
    });
    const layout = element("div");
    layout.className = "lineage-diagram-layout";
    const inspector = element("aside");
    inspector.className = "ds-panel studio-inspector lineage-inspector";
    inspector.setAttribute("aria-label", "Inspecteur de composition");
    const diagram = compositionDiagram(
      { id: "ssa", label: system.ssaName, kind: "ssa", children: groups },
      diagramSelection,
      (id) => {
        diagramSelection = id;
        const records = recordsByNode.get(id) ?? ssa;
        const first = records[0]!;
        const isSsa = id === "ssa";
        const isCo = id.startsWith('["co",');
        const name = isSsa ? ssaLabel(first) : isCo ? first.coName || "CO non renseigné" : first.clName || first.clId;
        inspector.replaceChildren(element("h2", "Inspecteur"), element("h4", "Détails · " + name));
        if (isSsa)
          inspector.append(
            facts([
              ["Patrimoine", first.patrimoine],
              ["Définition", first.definition],
              ["Filière", first.filiere],
            ]),
          );
        else {
          const values = (get: (row: LineageRow) => string) =>
            [...new Set(records.map(get).filter(Boolean))].join(" · ");
          inspector.append(
            facts([
              ["SSA", first.ssaName],
              ["CO", first.coName || "Non renseigné"],
              ["État", isCo ? "" : stateLabel(records)],
              ["Dépréciation", !isCo && records.some((row) => row.deprecated) ? "Déprécié" : ""],
              ["Fabricant", isCo ? "" : values((row) => row.manufacturer)],
              ["Modules", values((row) => row.moduleName)],
            ]),
          );
          if (!isCo) {
            inspector.append(action("Voir les usages", () => switchView("usages", first.clId)));
            if (openSoftware) inspector.append(action("Voir les flux", () => openSoftware?.(first)));
          }
        }
      },
      diagramZoom,
      (zoom) => {
        diagramZoom = zoom;
      },
    );
    layout.append(diagram, inspector);
    content.append(layout);
    if (showExchanges && exchanges) content.append(exchanges(system.ssaId));
  }

  function usages(cl: readonly LineageRow[]) {
    content.append(
      facts([
        ["État du CL", stateLabel(cl)],
        ["Dépréciation", cl.some((row) => row.deprecated) ? "Déprécié" : ""],
        ["Fabricant", [...new Set(cl.map((row) => row.manufacturer).filter(Boolean))].join(" · ")],
      ]),
    );
    if (openSoftware && cl[0]) content.append(action("Voir les flux", () => openSoftware?.(cl[0]!)));
    const usage = unique(cl, (row) => JSON.stringify([row.ssaId, lineageCoKey(row.coName)]));
    const list = element("ul");
    list.className = "lineage-list";
    for (const row of ordered(usage, ssaLabel)) {
      const item = element("li");
      item.append(
        element("strong", ssaLabel(row)),
        element("span", row.coName || "CO non renseigné"),
        action("Voir la composition", () => switchView("composition", row.ssaId)),
      );
      list.append(item);
    }
    content.append(element("h3", `${usage.length} rattachement${usage.length === 1 ? "" : "s"}`), list);
  }

  function modules(records: readonly LineageRow[]) {
    const deployments = groupBy(records, (row) =>
      JSON.stringify([row.deploymentLabel, row.moduleState, row.moduleNature]),
    );
    for (const [, current] of ordered([...deployments], ([, items]) => items[0]!.deploymentLabel)) {
      const first = current[0]!;
      const body = element("div");
      body.append(
        facts([
          ["État du module", first.moduleState],
          ["Nature", first.moduleNature],
        ]),
      );
      const list = element("ul");
      list.className = "lineage-list";
      const cls = ordered(
        unique(
          current.filter((row) => row.clId),
          (row) => row.clId,
        ),
        (row) => row.clName,
      );
      for (const row of cls) {
        const item = element("li");
        item.append(
          element("strong", row.clName || row.clId),
          action("Voir les usages", () => switchView("usages", row.clId)),
        );
        list.append(item);
      }
      if (!cls.length) list.append(element("li", "Aucun CL renseigné dans ce module."));
      body.append(list);
      content.append(
        toggleGroup(
          `${first.deploymentLabel || "Livraison non renseignée"} · ${cls.length} CL`,
          body,
          deployments.size === 1,
        ),
      );
    }
  }

  function render() {
    for (const [view, button] of views) button.setAttribute("aria-pressed", String(mode === view));
    heading.textContent = labels[mode];
    filters.hidden = !loaded;
    empty.hidden = loaded;
    status(
      diagnostic,
      loaded && skipped ? `${skipped} ligne(s) du fichier ignorée(s), faute d’identification exploitable.` : "",
    );
    diagnostic.hidden = !diagnostic.textContent;
    content.replaceChildren();
    if (!loaded) return;
    const source = mode === "composition" ? bySsa : mode === "usages" ? byCl : byModule;
    const getLabel =
      mode === "composition"
        ? ssaLabel
        : mode === "usages"
          ? (row: LineageRow) => row.clName || row.clId
          : (row: LineageRow) => row.moduleName || row.moduleId;
    const terms = searchTerms(search.value);
    const visible: { id: string; label: string }[] = [];
    for (const [id, records] of source) {
      const name = getLabel(records[0]!);
      if (!matchesSearchFields([name], terms)) continue;
      if (hideDeprecated.checked && records.every((row) => row.deprecated)) continue;
      visible.push({ id, label: name });
    }
    const choices = ordered(visible, (item) => item.label);
    // Duplicate labels remain separate and gain a visible identity.
    const labelsByName = groupBy(choices, (item) => key(item.label));
    selection.replaceChildren(
      ...choices.map(({ id, label }) =>
        option(id, (labelsByName.get(key(label))?.length ?? 0) > 1 ? `${label} · ${id}` : label),
      ),
    );
    selectionTitle.textContent =
      mode === "composition"
        ? "Sous-système applicatif"
        : mode === "usages"
          ? "Composant logiciel"
          : "Module de diffusion";
    selection.disabled = !choices.length;
    if (!choices.some(({ id }) => id === selected)) selected = choices[0]?.id ?? "";
    selection.value = selected;
    const records = (source.get(selected) ?? []).filter((row) => !hideDeprecated.checked || !row.deprecated);
    if (!records.length) {
      content.append(element("p", "Aucun résultat dans cette vue."));
      return;
    }
    content.append(element("h3", getLabel(records[0]!)));
    if (mode === "composition") composition(records);
    else if (mode === "usages") usages(records);
    else modules(records);
  }

  empty.append(
    element("p", "Importe le référentiel pour explorer la composition des SSA, les usages des CL et les modules."),
    action("Ouvrir Sources", openSources),
  );
  search.oninput = hideDeprecated.onchange = render;
  selection.onchange = () => {
    focusedCo = "";
    diagramSelection = "";
    diagramZoom = 1;
    selected = selection.value;
    render();
  };
  render();

  return {
    onSoftware(run: (row: LineageRow) => void) {
      openSoftware = run;
    },
    onExchanges(run: (id: string) => HTMLElement) {
      exchanges = run;
      render();
    },
    refresh() {
      render();
    },
    onComposer(run: (id: string) => boolean) {
      openComposer = run;
      render();
    },
    route: () => [mode, selected, focusedCo, ...(mode === "composition" ? [compositionMode, diagramSelection] : [])],
    capture() {
      const saved = {
        mode,
        selected,
        focusedCo,
        compositionMode,
        diagramSelection,
        diagramZoom,
        showExchanges,
        query: search.value,
        hide: hideDeprecated.checked,
      };
      const expanded = Array.from(content.querySelectorAll("details"), (item) => item.open);
      return () => {
        ({ mode, selected, focusedCo, compositionMode, diagramSelection, diagramZoom, showExchanges } = saved);
        search.value = saved.query;
        hideDeprecated.checked = saved.hide;
        render();
        content.querySelectorAll("details").forEach((item, i) => {
          item.open = expanded[i] ?? false;
        });
      };
    },
    showModule(id: string) {
      hideDeprecated.checked = false;
      switchView("modules", id);
      heading.focus();
    },
    setDataset(dataset: LineageDataset) {
      rows = dataset.rows;
      skipped = dataset.skipped;
      loaded = true;
      bySsa = groupBy(rows, (row) => row.ssaId);
      byCl = groupBy(
        rows.filter((row) => row.clId),
        (row) => row.clId,
      );
      byModule = groupBy(
        rows.filter((row) => row.moduleId),
        (row) => row.moduleId,
      );
      const coCount = new Set(
        rows.filter((row) => row.coName).map((row) => JSON.stringify([row.ssaId, lineageCoKey(row.coName)])),
      ).size;
      renderStats(summary, [
        [bySsa.size, "SSA"],
        [coCount, "CO"],
        [byCl.size, "CL"],
        [byModule.size, "modules"],
      ]);
      switchView("composition");
    },
    showCl(id: string) {
      hideDeprecated.checked = false;
      switchView("usages", id);
      heading.focus();
    },
    showSsa(id: string, coKey = "") {
      hideDeprecated.checked = false;
      switchView("composition", id, coKey);
      heading.focus();
    },
  };
}
