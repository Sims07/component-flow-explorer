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
