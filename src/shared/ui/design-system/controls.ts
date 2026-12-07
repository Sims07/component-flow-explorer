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
