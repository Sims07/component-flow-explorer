import { action, element, field } from "../shared/ui/design-system/controls";
import type { Hit } from "./discovery";
import type { Choice } from "./guides";
import { renderGuideStats, renderGuideVisual } from "./guide-visuals";

export interface DashboardState {
  filter: string;
  page: number;
  category?: string | undefined;
  selected?: number | undefined;
}
type Open = (target: Pick<Hit, "id" | "kind" | "co">) => void;
export const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const limit = 30;

interface Result {
  choice: Choice;
  categories: string[];
}

export function dashboardResults(guide: Choice): { rows: Result[]; categories: Choice[] } {
  const items = (guide.next?.() ?? []).map((item, index) =>
    guide.analysis === "security" && index >= 2 && item.label !== "Niveau non renseigné"
      ? { ...item, label: "Niveau : " + item.label }
      : item,
  );
  if (guide.analysis !== "quality" && guide.analysis !== "security")
    return { rows: items.map((choice) => ({ choice, categories: [] })), categories: [] };
  const rows: Result[] = [];
  const byFlow = new Map<string, Result>();
  for (const group of items) {
    for (const choice of group.next?.() ?? []) {
      const existing = guide.analysis === "security" && choice.target ? byFlow.get(choice.target.id) : undefined;
      if (existing) existing.categories.push(group.label);
      else {
        const row = { choice, categories: [group.label] };
        rows.push(row);
        if (guide.analysis === "security" && choice.target) byFlow.set(choice.target.id, row);
      }
    }
  }
  return { rows, categories: items };
}

function appendDetails(container: HTMLElement, item: Choice, open: Open) {
  if (item.target) {
    const target = item.target;
    const destination = action("Ouvrir dans l’explorateur", () => open(target));
    destination.className = "ds-primary";
    container.append(destination);
  }
  const children = item.next?.() ?? [];
  if (!children.length) return;
  const list = element("div");
  list.className = "guide-detail-list";
  if (item.count !== undefined) {
    const heading = element("p", "Rattachements et éléments liés · " + item.label);
    container.append(heading);
    list.classList.add("guide-relations");
  }
  let shown = 0;
  const more = action("Afficher plus de détails", () => add());
  function add() {
    for (const child of children.slice(shown, shown + limit)) {
      const card = element("div");
      card.className = "ds-panel";
      card.append(element("strong", child.label), element("p", child.detail));
      if (child.relation) {
        const link = element("div");
        link.className = "guide-connection";
        link.append(element("span", child.relation[0]), element("strong", "→"), element("span", child.relation[1]));
        card.append(link);
      }
      if (child.target) {
        const target = child.target;
        card.append(action("Ouvrir " + child.label, () => open(target)));
      }
      if (child.next) {
        const details = element("details");
        details.append(element("summary", "Afficher les détails"));
        details.addEventListener("toggle", () => {
          if (details.open && details.children.length === 1)
            appendDetails(details, { label: child.label, detail: child.detail, next: child.next! }, open);
        });
        card.append(details);
      }
      list.append(card);
    }
    shown += limit;
    more.hidden = shown >= children.length;
  }
  container.append(list, more);
  add();
}

export function renderDashboard(panel: HTMLElement, guide: Choice, state: DashboardState, open: Open) {
  const { rows, categories } = dashboardResults(guide);
  const stats = element("div");
  stats.className = "ds-stats guide-stats";
  const visual = element("div");
  if (guide.analysis === "shared") rows.sort((a, b) => (b.choice.count ?? 0) - (a.choice.count ?? 0));
  const categoryBar = element("div");
  categoryBar.className = "ds-segment";
  categoryBar.setAttribute("role", "group");
  categoryBar.setAttribute("aria-label", "Catégories de résultats");
  const filter = element("input");
  filter.type = "search";
  filter.value = state.filter;
  const count = element("p");
  count.setAttribute("role", "status");
  const layout = element("div");
  layout.className = "guide-dashboard";
  const main = element("div");
  main.className = "ds-panel guide-results";
  const table = element("table");
  table.className = "guide-items guide-table";
  const head = element("thead");
  const headings = element("tr");
  const columns = {
    deprecated: ["CL déprécié", "SSA et patrimoines concernés", "SSA"],
    shared: ["CL mutualisé", "SSA et patrimoines utilisateurs", "SSA"],
    deployment: ["Module · livraison", "Nature et état", "SSA potentiels"],
    transverse: ["Émetteur → récepteur", "Échange et SSA"],
    middleware: ["Middleware", "Informations", "Flux"],
    security: ["Flux technique", "Protections déclarées", "Catégories"],
    synchronous: ["Flux synchrone", "Appelant → appelé · transactionnel"],
    quality: ["Élément rapproché", "Sens et provenance", "Statut"],
  } as const;
  const labels = guide.analysis ? columns[guide.analysis] : ["Résultat", "Informations"];
  for (const label of labels) {
    const th = element("th", label);
    th.scope = "col";
    headings.append(th);
  }
  head.append(headings);
  const body = element("tbody");
  table.append(head, body);
  const pages = element("div");
  pages.className = "ds-segment";
  pages.setAttribute("role", "group");
  pages.setAttribute("aria-label", "Pagination des résultats");
  const inspector = element("aside");
  inspector.className = "ds-panel guide-inspector";
  inspector.setAttribute("aria-label", "Détail du résultat");
  const close = action("Fermer le détail", () => {
    const selected = state.selected;
    state.selected = undefined;
    renderInspector();
    updatePressed();
    table.querySelector<HTMLButtonElement>('[data-result="' + selected + '"]')?.focus();
  });
  close.className = "ds-quiet";
  const detail = element("div");
  inspector.append(close, detail);
  const updatePressed = () => {
    for (const button of table.querySelectorAll("button"))
      button.setAttribute("aria-pressed", String(button.dataset.result === String(state.selected)));
  };
  function renderInspector() {
    const row = state.selected === undefined ? undefined : rows[state.selected];
    close.hidden = !row;
    detail.replaceChildren(element("h3", row?.choice.label ?? "Détail du résultat"));
    if (!row) {
      detail.append(element("p", "Sélectionnez un résultat pour consulter ses détails sans quitter l’analyse."));
      return;
    }
    detail.append(element("p", row.choice.detail));
    if (row.categories.length) detail.append(element("p", row.categories.join(" · ")));
    if (row.choice.relation) {
      const link = element("div");
      link.className = "guide-connection";
      link.append(
        element("span", row.choice.relation[0]),
        element("strong", "→"),
        element("span", row.choice.relation[1]),
      );
      detail.append(link);
    }
    appendDetails(detail, row.choice, open);
  }
  function select(index: number) {
    state.selected = index;
    renderInspector();
    updatePressed();
    if (window.matchMedia?.("(max-width: 760px)").matches) {
      inspector.scrollIntoView?.({ block: "start" });
      close.focus({ preventScroll: true });
    }
  }
  function refresh() {
    const search = normalize(filter.value);
    const matches = rows
      .map((row, index) => ({ ...row, index }))
      .filter(
        ({ choice, categories }) =>
          (!state.category || categories.includes(state.category)) &&
          normalize([choice.label, choice.detail, ...categories].join(" ")).includes(search),
      );
    state.page = Math.min(state.page, Math.max(0, Math.ceil(matches.length / limit) - 1));
    if (state.selected !== undefined && !matches.some((row) => row.index === state.selected)) {
      state.selected = undefined;
      renderInspector();
    }
    renderGuideStats(stats, guide, matches);
    renderGuideVisual(visual, guide, matches);
    const start = state.page * limit;
    count.textContent =
      matches.length > limit
        ? start + 1 + "–" + Math.min(start + limit, matches.length) + " sur " + matches.length
        : matches.length
          ? matches.length + " résultat(s)"
          : "Aucun résultat dans ce périmètre.";
    body.replaceChildren();
    for (const { choice, categories, index } of matches.slice(start, start + limit)) {
      const button = action("", () => select(index));
      button.dataset.result = String(index);
      button.textContent = choice.label;
      const row = element("tr");
      const name = element("td");
      name.append(button);
      row.append(name, element("td", choice.detail));
      if (choice.count !== undefined) row.append(element("td", String(choice.count)));
      else if (categories.length) row.append(element("td", categories.join(" · ")));
      body.append(row);
    }
    updatePressed();
    pages.replaceChildren();
    if (matches.length > limit) {
      for (const [delta, text] of [
        [-1, "Page précédente"],
        [1, "Page suivante"],
      ] as const) {
        const button = action(text, () => {
          state.page += delta;
          refresh();
          table.querySelector("button")?.focus();
        });
        button.disabled = delta === 1 ? start + limit >= matches.length : start === 0;
        pages.append(button);
      }
    }
  }
  for (const group of [{ label: "Tous", detail: "" }, ...categories]) {
    if (!categories.length) break;
    const button = action(group.label + (group.detail ? " · " + group.detail : ""), () => {
      state.category = group.label === "Tous" ? undefined : group.label;
      state.page = 0;
      for (const control of categoryBar.querySelectorAll("button"))
        control.setAttribute("aria-pressed", String(control === button));
      refresh();
    });
    button.setAttribute(
      "aria-pressed",
      String(state.category === group.label || (!state.category && group.label === "Tous")),
    );
    categoryBar.append(button);
  }
  filter.oninput = () => {
    state.filter = filter.value;
    state.page = 0;
    refresh();
  };
  const scroll = element("div");
  scroll.className = "guide-table-scroll";
  scroll.append(table);
  main.append(field("Rechercher dans les résultats", filter), count, scroll, pages);
  const side = element("div");
  side.className = "guide-side";
  side.append(inspector, visual);
  layout.append(main, side);
  panel.append(stats, categoryBar, layout);
  refresh();
  renderInspector();
}
