import { commandIcon } from "../../shared/ui/design-system/controls";

/** Relocate the actual controls instead of duplicating filter or display state. */
export function mountArchitectureToolbar(
  doc: Document,
  sharedSearch: {
    edit: () => void;
    clear: () => void;
  },
) {
  function control<T extends HTMLElement>(id: string): T {
    const node = doc.getElementById(id);
    if (!node) throw new Error("Missing control: " + id);
    return node as T;
  }
  const toolbar = control("architecture-toolbar");
  const actions = control("architecture-actions");
  const display = commandIcon(control<HTMLButtonElement>("architecture-display"), "sliders");
  const displayPanel = control("architecture-display-panel");
  const filters = control<HTMLButtonElement>("toggle-filters");
  const inspector = control<HTMLButtonElement>("toggle-inspector");
  const fullscreen = control<HTMLButtonElement>("fullscreen");
  const mapPanels = control("map-panels");
  const graphTools = control("graph-tools");
  const panelOptions = control<HTMLDetailsElement>("map-panel-options");
  const panelParent = panelOptions.parentElement;
  if (!panelParent) throw new Error("Missing panel options container");
  const mapTools: HTMLElement = panelParent;
  const focus = control("graph-focus-control");
  const nameField = control("architecture-name-field");
  const kindFilters = control("architecture-filters");
  const nameSlot = control("architecture-component-search");
  const sharedSearchLabel = control("search-label");
  const sharedSearchCaption = control("search-caption");
  const context = control("architecture-business-context");
  const shared = control("architecture-shared-search");
  const editShared = control<HTMLButtonElement>("architecture-edit-shared-search");
  editShared.onclick = sharedSearch.edit;
  control<HTMLButtonElement>("architecture-clear-shared-search").onclick = () => {
    sharedSearch.clear();
    filters.focus();
  };
  function showSharedSearch(query: string) {
    const value = query.trim().replace(/\s+/gu, " ");
    shared.hidden = !value;
    editShared.textContent = value ? "Recherche commune : " + value : "";
    editShared.title = value ? "Modifier la recherche commune : " + value : "";
  }

  function setDisplay(open: boolean, returnFocus = false) {
    displayPanel.hidden = !open;
    display.setAttribute("aria-expanded", String(open));
    if (returnFocus) display.focus();
  }
  display.onclick = () => setDisplay(Boolean(displayPanel.hidden));
  doc.addEventListener("pointerdown", (event) => {
    if (displayPanel.hidden || !(event.target instanceof Node)) return;
    if (!display.contains(event.target) && !displayPanel.contains(event.target)) setDisplay(false);
  });
  toolbar.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || displayPanel.hidden) return;
    event.preventDefault();
    setDisplay(false, true);
  });
  function show(active: boolean) {
    if (active === !toolbar.hidden) return;
    toolbar.hidden = !active;
    sharedSearchCaption.textContent = active ? "Recherche commune avec Cartographie" : "Recherche";
    sharedSearchLabel.title = sharedSearchCaption.textContent;
    setDisplay(false);
    if (active) {
      panelOptions.open = false;
      actions.prepend(filters, focus);
      actions.append(inspector, fullscreen);
      displayPanel.append(graphTools, panelOptions);
    } else {
      mapPanels.append(filters, inspector, fullscreen);
      graphTools.append(focus);
      mapTools.append(panelOptions, graphTools);
      kindFilters.querySelector("legend")?.after(nameField);
      context.hidden = true;
    }
  }
  function showLocator(canLocate: boolean) {
    nameSlot.hidden = canLocate;
    if (canLocate) {
      if (nameField.parentElement !== kindFilters) kindFilters.querySelector("legend")?.after(nameField);
    } else if (nameField.parentElement !== nameSlot) nameSlot.append(nameField);
  }
  return { show, showLocator, showSharedSearch };
}
