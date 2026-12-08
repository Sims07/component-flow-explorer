import { element } from "../../shared/ui/design-system/controls";

export interface LegendEntry {
  readonly label: string;
  readonly color: string;
}

export const missingMacroColor = "#596579";
const order = new Intl.Collator("fr", { numeric: true });

export function macroColors(values: Iterable<string>): ReadonlyMap<string, LegendEntry> {
  const names = [...new Set(values)].sort((a, b) => order.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0));
  const entries = new Map<string, LegendEntry>();
  let index = 0;
  for (const name of names) {
    const hue = (217 + index * 137.508) % 360;
    entries.set(name, {
      label: name === "Non renseigné" ? name + " (déclaré)" : name || "Non renseigné",
      color: name ? "hsl(" + hue.toFixed(2) + ", 60%, 33%)" : missingMacroColor,
    });
    if (name) index++;
  }
  return entries;
}

export const patrimoineLinkColors: ReadonlyMap<string, LegendEntry> = new Map([
  ["Interne", { label: "Interne au patrimoine", color: "#69458c" }],
  ["Transverse", { label: "Entre patrimoines", color: "#246783" }],
  ["Indéterminé", { label: "Patrimoine non renseigné", color: missingMacroColor }],
]);

export function legendEntries(
  title: string,
  colors: ReadonlyMap<string, LegendEntry>,
  visible: ReadonlySet<string>,
  lines = false,
): HTMLElement {
  const group = element("div");
  group.className = "ssa-legend-group";
  group.append(element("strong", title));
  const list = element("ul");
  for (const [key, { label, color }] of colors) {
    if (!visible.has(key)) continue;
    const item = element("li");
    const swatch = element("span");
    swatch.className = lines ? "ssa-legend-swatch ssa-legend-line" : "ssa-legend-swatch";
    swatch.setAttribute("aria-hidden", "true");
    swatch.style.backgroundColor = color;
    item.append(swatch, element("span", label));
    list.append(item);
  }
  group.append(list);
  return group;
}
