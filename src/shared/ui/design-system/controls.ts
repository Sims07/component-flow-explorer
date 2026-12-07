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
