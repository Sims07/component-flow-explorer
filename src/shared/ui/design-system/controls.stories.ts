import {
  action,
  commandGroup,
  commandIcon,
  element,
  field,
  renderStats,
  scoreCell,
  scoreLegend,
  sortableTable,
  status,
} from "./controls";

export default { title: "Design System/Contrôles" };

export const Default = {
  render: () => action("Importer", () => undefined),
};

export const Disabled = {
  render: () => {
    const button = action("Lecture en cours", () => undefined);
    button.disabled = true;
    return button;
  },
};

export const Field = {
  render: () => field("Rechercher un composant", element("input")),
};

export const Loading = {
  args: { label: "Import en cours", description: "Analyse et validation des flux…" },
  render: ({ label, description }: { label: string; description: string }) => {
    const container = element("div");
    const message = element("p");
    status(message, description);
    const progress = element("progress");
    progress.className = "ds-progress";
    progress.setAttribute("aria-label", label);
    container.append(message, progress);
    return container;
  },
};

export const GraphLayoutLoading = {
  ...Loading,
  args: { label: "Calcul de la carte", description: "Calcul de la disposition…" },
};

export const Error = {
  render: () => {
    const target = element("p");
    status(target, "Import impossible : fichier invalide.", true);
    return target;
  },
};

export const Navigation = {
  render: () => {
    const nav = element("nav");
    nav.className = "ds-views";
    for (const label of ["Cartographie", "Dépendances", "Flux détaillés"]) {
      const button = action(label, () => {
        for (const item of nav.children) item.setAttribute("aria-pressed", String(item === button));
      });
      button.setAttribute("aria-pressed", String(label === "Cartographie"));
      nav.append(button);
    }
    return nav;
  },
};

export const SortableTable = {
  render: () => {
    const count = { label: "Flux", value: (item: { count: number }) => item.count, descending: true };
    return sortableTable(
      "Composants fictifs",
      [
        { name: "Service A", count: 2 },
        { name: "Service B", count: 12 },
      ],
      [{ label: "Composant", value: (item) => item.name }, count],
      count,
      (item) => {
        const row = element("tr");
        row.append(element("td", item.name), element("td", String(item.count)));
        return row;
      },
    );
  },
};

export const Scorecard = {
  render: () => {
    const container = element("div");
    const table = element("table");
    table.className = "ds-scorecard";
    table.append(element("caption", "Nombre de flux fictifs"));
    const values = [0, 1, 2, 4, 5, 9, 10, 125];
    const detail = element("p", "Sélectionner la cellule interactive.");
    detail.setAttribute("role", "status");
    const head = element("thead");
    const headings = element("tr");
    for (const [index] of values.entries()) {
      const th = element("th", "Cible " + (index + 1));
      th.scope = "col";
      headings.append(th);
    }
    head.append(headings);
    table.append(head);
    const body = element("tbody");
    const row = element("tr");
    for (const value of values) {
      const cell = scoreCell(value);
      if (value === 5) {
        const button = action(String(value), () => {
          detail.textContent = "5 flux fictifs sélectionnés";
        });
        button.className = "ds-score-action";
        button.setAttribute("aria-label", "5 flux fictifs, échange réciproque");
        cell.replaceChildren(button);
        cell.dataset.mark = "↔";
      }
      if (value === 0) cell.classList.add("ds-matrix-diagonal");
      row.append(cell);
    }
    body.append(row);
    table.append(body);
    container.append(scoreLegend(), table, detail);
    return container;
  },
};

export const CompactToolbar = {
  render: () => {
    const toolbar = element("div");
    toolbar.className = "ds-toolbar";
    const filters = action("Filtres", () => {
      filters.setAttribute("aria-expanded", String(filters.getAttribute("aria-expanded") !== "true"));
    });
    filters.className = "ds-quiet";
    filters.setAttribute("aria-expanded", "true");
    const reset = action("Réinitialiser", () => undefined);
    reset.className = "ds-quiet";
    toolbar.append(
      filters,
      reset,
      action("Cadrer", () => undefined),
    );
    return toolbar;
  },
};

export const InspectorActions = {
  render: () => {
    const panel = element("div");
    panel.className = "ds-panel ds-action-stack";
    panel.append(
      element("h2", "Inspecteur"),
      action("Explorer les dépendances", () => undefined),
      action("Flux fictif entrant", () => undefined),
      action("Flux fictif sortant", () => undefined),
    );
    return panel;
  },
};

export const GraphFocus = {
  render: () => {
    const toolbar = element("div");
    toolbar.className = "ds-toolbar";
    for (const label of ["Noms des flux", "Mode focus"]) {
      const control = element("input");
      control.type = "checkbox";
      control.checked = label === "Mode focus";
      const item = element("label");
      item.className = "ds-check";
      item.append(control, label);
      toolbar.append(item);
    }
    return toolbar;
  },
};

export const ArchitectureDisplay = {
  render: () => {
    const panel = element("div");
    panel.className = "ds-panel ds-toolbar";
    panel.id = "story-architecture-display";
    panel.hidden = true;
    const tracing = element("select");
    for (const label of ["Direct", "Orthogonal (90°)"]) tracing.append(element("option", label));
    const display = commandIcon(
      action("Affichage", () => {
        panel.hidden = !panel.hidden;
        display.setAttribute("aria-expanded", String(!panel.hidden));
      }),
      "sliders",
    );
    display.setAttribute("aria-controls", panel.id);
    display.setAttribute("aria-expanded", "false");
    panel.append(field("Tracé des flux", tracing));
    const container = element("div");
    container.append(commandGroup("Affichage de la carte", display), panel);
    return container;
  },
};

export const CompactDisclosure = {
  render: () => {
    const details = element("details");
    details.className = "ds-disclosure";
    const summary = element("summary", "Sources ");
    const count = element("span", "(2)");
    count.className = "ds-counter";
    summary.append(count);
    const panel = element("div", "Les deux sources sont chargées.");
    panel.className = "ds-panel";
    details.append(summary, panel);
    return details;
  },
};

export const CompactStatistics = {
  render: () => {
    const stats = element("div");
    stats.className = "ds-stats";
    renderStats(stats, [
      [4, "patrimoines"],
      [12, "échanges"],
      [6, "internes"],
      [5, "transverses"],
      [1, "indéterminés"],
    ]);
    return stats;
  },
};

export const Espaces = {
  render: () => {
    const nav = element("nav");
    nav.className = "ds-toolbar ds-workspace-nav";
    nav.setAttribute("aria-label", "Espaces de travail");
    for (const name of ["Explorer", "Analyser", "Composer"]) {
      const button = action(name, () => {
        for (const child of nav.children) child.setAttribute("aria-pressed", String(child === button));
      });
      button.className = "ds-quiet";
      button.setAttribute("aria-pressed", String(name === "Explorer"));
      nav.append(button);
    }
    return nav;
  },
};

export const AnalysisIndicators = {
  render: () => {
    const stats = element("div");
    stats.className = "ds-stats ds-kpis";
    renderStats(stats, [
      [25, "composants"],
      [39, "flux"],
      [33, "synchrones", "sync"],
      [6, "asynchrones", "async"],
    ]);
    return stats;
  },
};

export const DirectConnections = {
  render: () => {
    const stats = element("div");
    stats.className = "ds-stats ds-directions";
    renderStats(stats, [
      [5, "Flux entrants visibles"],
      [3, "Flux sortants visibles"],
    ]);
    return stats;
  },
};

export const SegmentedCommands = {
  render: () => {
    const toolbar = element("div");
    toolbar.className = "ds-toolbar ds-command-band";
    const primary = commandIcon(
      action("Tracer un flux", () => undefined),
      "flow",
    );
    primary.classList.add("ds-primary");
    const undo = commandIcon(
      action("Annuler", () => undefined),
      "undo",
      true,
    );
    undo.disabled = true;
    const snap = commandIcon(
      action("Magnétisme", () =>
        snap.setAttribute("aria-pressed", String(snap.getAttribute("aria-pressed") !== "true")),
      ),
      "magnet",
    );
    snap.setAttribute("aria-pressed", "true");
    toolbar.append(primary, commandGroup("Historique", undo), commandGroup("Organisation", snap));
    return toolbar;
  },
};
