export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = ""): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  result.textContent = text;
  return result;
}

export function action(text: string, run: () => void): HTMLButtonElement {
  const button = element("button", text);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}

/** A labelled group of related commands; native buttons keep their own state and focus. */
export function commandGroup(label: string, ...commands: HTMLElement[]): HTMLDivElement {
  const group = element("div");
  group.className = "ds-segment";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  group.append(...commands);
  return group;
}

const commandPaths = {
  add: "M12 5v14M5 12h14",
  edit: "m4 20 4-1 12-12-4-4L4 15zM13 6l4 4",
  export: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  flow: "M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9m-3-3 3 3 3-3",
  undo: "m9 5-5 5 5 5M4 10h10a5 5 0 0 1 0 10",
  redo: "m15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10",
  align: "M3 3v18M6 5h14v5H6zM6 14h9v5H6z",
  magnet: "M5 4v8a7 7 0 0 0 14 0V4h-5v8a2 2 0 0 1-4 0V4z",
  layout: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h18v7H3z",
  sliders: "M4 6h5m5 0h6M4 12h10m5 0h1M4 18h3m5 0h8M9 4v4m5 2v4m-7 2v4",
  group: "M3 3h5v5H3zM3 16h5v5H3zM16 9h5v6h-5zM8 5h4v13H8M12 12h4",
  library: "M3 4h18v16H3zM9 4v16",
  inspector: "M3 4h18v16H3zM15 4v16",
  fit: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 8h8v8H8z",
} as const;

/** Adds a local decorative icon; icon-only commands retain their text and accessible name. */
export function commandIcon(
  button: HTMLButtonElement,
  icon: keyof typeof commandPaths,
  compact = false,
): HTMLButtonElement {
  const label = element("span", button.textContent ?? "");
  if (compact) {
    label.className = "ds-command-label";
    button.title = button.getAttribute("aria-label") ?? label.textContent ?? "";
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", commandPaths[icon]);
  svg.append(path);
  button.classList.add("ds-command");
  if (compact) button.classList.add("ds-command-compact");
  button.replaceChildren(svg, label);
  return button;
}

export function field(label: string, control: HTMLElement): HTMLLabelElement {
  const result = element("label", label);
  result.className = "ds-field";
  result.append(control);
  return result;
}

export function option(value: string, label: string): HTMLOptionElement {
  const result = element("option", label);
  result.value = value;
  return result;
}

export function status(target: HTMLElement, message: string, error = false): void {
  target.setAttribute("role", error ? "alert" : "status");
  target.textContent = message;
}

export type Stat = readonly [value: number, label: string, tone?: "sync" | "async" | "other"];

export function renderStats(target: HTMLElement, indicators: readonly Stat[]): void {
  target.replaceChildren(
    ...indicators.map(([value, label, tone]) => {
      const item = element("div");
      if (tone) item.dataset.tone = tone;
      item.append(element("strong", String(value)), " ", element("span", label));
      return item;
    }),
  );
}

export interface SortColumn<T> {
  readonly label: string;
  readonly value: (item: T) => string | number;
  readonly descending?: boolean;
}

export function sortableTable<T>(
  caption: string,
  items: readonly T[],
  columns: readonly SortColumn<T>[],
  initial: SortColumn<T>,
  renderRow: (item: T) => HTMLTableRowElement,
  limit = items.length,
): HTMLTableElement {
  const table = element("table");
  table.append(element("caption", caption));
  const head = element("thead");
  const headings = element("tr");
  const body = element("tbody");
  let active = initial;
  let descending = initial.descending ?? false;
  const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
  const headers = columns.map((column) => {
    const th = element("th");
    th.scope = "col";
    const indicator = element("span");
    indicator.setAttribute("aria-hidden", "true");
    const button = action(column.label, () => {
      descending = active === column ? !descending : (column.descending ?? false);
      active = column;
      refresh();
    });
    button.append(indicator);
    th.append(button);
    headings.append(th);
    return { column, th, indicator };
  });
  function refresh() {
    for (const { column, th, indicator } of headers) {
      if (column === active) {
        th.setAttribute("aria-sort", descending ? "descending" : "ascending");
        indicator.textContent = descending ? " ↓" : " ↑";
      } else {
        th.removeAttribute("aria-sort");
        indicator.textContent = " ↕";
      }
    }
    const ranked = [...items].sort((a, b) => {
      const left = active.value(a);
      const right = active.value(b);
      const order =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : collator.compare(String(left), String(right));
      return descending ? -order : order;
    });
    body.replaceChildren(...ranked.slice(0, limit).map(renderRow));
  }
  head.append(headings);
  table.append(head, body);
  refresh();
  return table;
}

const scoreBands = [
  { minimum: 0, label: "0" },
  { minimum: 1, label: "1" },
  { minimum: 2, label: "2–4" },
  { minimum: 5, label: "5–9" },
  { minimum: 10, label: "10+" },
] as const;

export function scoreCell(value: number): HTMLTableCellElement {
  const cell = element("td", String(value));
  let minimum = 0;
  for (const band of scoreBands) {
    if (value >= band.minimum) minimum = band.minimum;
  }
  cell.className = "ds-score";
  cell.dataset.score = String(minimum);
  return cell;
}

export function scoreLegend(): HTMLElement {
  const legend = element("div");
  legend.className = "ds-score-legend";
  legend.append(element("span", "Nombre de flux :"));
  for (const band of scoreBands) {
    const swatch = element("span", band.label);
    swatch.className = "ds-score";
    swatch.dataset.score = String(band.minimum);
    legend.append(swatch);
  }
  legend.append(element("span", "Intensité des échanges, pas criticité."));
  return legend;
}

export function actionCard(title: string, description: string, run: () => void, icon: SVGElement): HTMLButtonElement {
  const button = action("", run);
  button.className = "ds-action-card";
  button.setAttribute("aria-label", "Ouvrir " + title);
  button.setAttribute("aria-description", description);
  const mark = element("span");
  mark.className = "ds-action-card-icon";
  mark.setAttribute("aria-hidden", "true");
  mark.append(icon);
  const arrow = element("span", "→");
  arrow.className = "ds-action-card-arrow";
  arrow.setAttribute("aria-hidden", "true");
  const caption = element("span", description);
  caption.className = "ds-action-card-description";
  button.append(mark, element("strong", title), arrow, caption);
  return button;
}

export function metricGroup(title: string, values: readonly Stat[]): HTMLElement {
  const group = element("section");
  group.className = "ds-panel ds-metric-group";
  const stats = element("div");
  stats.className = "ds-stats";
  renderStats(stats, values);
  group.append(element("h3", title), stats);
  return group;
}
