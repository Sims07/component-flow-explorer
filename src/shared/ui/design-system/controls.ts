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
