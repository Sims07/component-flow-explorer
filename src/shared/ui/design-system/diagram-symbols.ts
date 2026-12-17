import { action, element } from "./controls";

export function diagramBadge(text: string) {
  const pill = element("span", text);
  pill.className = "studio-badge";
  return pill;
}

export function umlComponent() {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [key, value] of Object.entries({ viewBox: "0 0 24 24", width: "23", height: "23", "aria-hidden": "true" }))
    icon.setAttribute(key, value);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [key, value] of Object.entries({
    d: "M5 7V3h16v18H5v-4m0-4v-2m-3-4h7v4H2zm0 6h7v4H2z",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.5",
    "stroke-linejoin": "round",
  }))
    path.setAttribute(key, value);
  icon.append(path);
  return icon;
}

export function diagramChild(kind: "co" | "cl", label: string, run: () => void) {
  const button = action("", run);
  button.className = "studio-child studio-" + kind;
  button.setAttribute("aria-label", kind.toUpperCase() + " · " + label);
  button.title = label;
  if (kind === "co") button.append(diagramBadge("CO"), element("strong", label));
  else {
    const words = element("span");
    words.append(element("strong", label), element("small", "CL"));
    button.append(umlComponent(), words);
  }
  return button;
}
