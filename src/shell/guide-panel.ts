import { matchesSearchFields, searchTerms } from "../shared/domain/text-search";
import { action, element, field } from "../shared/ui/design-system/controls";
import type { LineageRow } from "../flow-exploration/domain/lineage";
import { buildGuides, type Choice } from "./guides";
import { renderDashboard, type DashboardState } from "./guide-dashboard";
import type { Hit, Sources } from "./discovery";

interface Level extends DashboardState {
  choice: Choice;
}
const limit = 30;
export function mountGuide(
  panel: HTMLElement,
  sources: () => Sources,
  open: (target: Pick<Hit, "id" | "kind" | "co">) => void,
) {
  let model: ReturnType<typeof buildGuides> | undefined;
  let path: Level[] = [];
  const catalog = () => (model ??= buildGuides(sources()));
  function enter(choice: Choice) {
    path = [...path, { choice, filter: "", page: 0 }];
    render();
  }
  function render() {
    const level = path.at(-1);
    panel.hidden = !level;
    panel.replaceChildren();
    if (!level) return;
    const crumbs = element("nav");
    crumbs.className = "ds-toolbar";
    crumbs.setAttribute("aria-label", "Étapes du parcours");
    path.slice(0, -1).forEach(({ choice }, index) => {
      const button = action(choice.label, () => {
        path = path.slice(0, index + 1);
        render();
      });
      button.className = "ds-quiet";
      crumbs.append(button, element("span", "›"));
    });
    const title = element("h2", level.choice.label);
    title.className = "ds-page-title";
    title.tabIndex = -1;
    const description = element("p", level.choice.detail);
    description.className = "ds-section-caption";
    if (level.choice.analysis) {
      panel.append(crumbs, title, description);
      renderDashboard(panel, level.choice, level, open);
      title.focus();
      return;
    }
    const items = level.choice.next?.() ?? [];
    const filter = element("input");
    filter.type = "search";
    filter.value = level.filter;
    const count = element("p");
    count.setAttribute("role", "status");
    const results = element("div");
    results.className = "guide-items";
    const pages = element("div");
    pages.className = "ds-segment";
    pages.setAttribute("role", "group");
    pages.setAttribute("aria-label", "Pagination");
    const refresh = () => {
      const terms = searchTerms(filter.value);
      const matches = terms.length
        ? items.filter((item) => matchesSearchFields([item.label, item.detail], terms))
        : items;
      const start = level.page * limit;
      count.textContent = matches.length
        ? matches.length > limit
          ? start + 1 + "–" + Math.min(start + limit, matches.length) + " sur " + matches.length
          : matches.length + " élément(s)"
        : terms.length
          ? "Aucun résultat pour ce filtre."
          : "Aucun élément dans ce périmètre.";
      results.replaceChildren();
      pages.replaceChildren();
      for (const item of matches.slice(start, start + limit)) {
        const label = element("strong", item.label);
        const detail = element("span", item.detail);
        const row =
          item.target || item.next
            ? action("", () => {
                if (item.target) open(item.target);
                else enter(item);
              })
            : element("p");
        row.append(label, detail);
        if (row instanceof HTMLButtonElement) row.classList.add("ds-choice-card");
        if (item.next) label.append(" ›");
        results.append(row);
      }
      if (matches.length > limit) {
        for (const [delta, text] of [
          [-1, "Page précédente"],
          [1, "Page suivante"],
        ] as const) {
          const button = action(text, () => {
            level.page += delta;
            refresh();
            title.focus();
          });
          button.disabled = delta === 1 ? start + limit >= matches.length : start === 0;
          pages.append(button);
        }
      }
    };
    filter.oninput = () => {
      level.page = 0;
      level.filter = filter.value;
      refresh();
    };
    panel.append(crumbs, title, description);
    if (items.length > 5 || level.filter) panel.append(field("Filtrer cette étape", filter));
    panel.append(count, results, pages);
    refresh();
    title.focus();
  }
  function start(hierarchy = false) {
    path = [];
    const data = sources();
    const tips = [
      !data.reference ? "le référentiel pour la composition, les CL et les livraisons" : "",
      !data.macro ? "les échanges SSA pour les liens entre patrimoines" : "",
      !data.technical || data.demo ? "les échanges techniques pour analyser les flux" : "",
    ].filter(Boolean);
    enter({
      label: "Explorer pas à pas",
      detail:
        (data.demo ? "Démonstration. " : "") +
        (tips.length
          ? "Importez " + tips.join(", ") + "."
          : "Choisissez une analyse ou explorez la hiérarchie du patrimoine aux flux."),
      next: () => catalog().guides,
    });
    const first = catalog().guides[0];
    if (hierarchy && data.reference && first) enter(first);
  }
  return {
    start,
    fromCl(row: LineageRow) {
      start();
      enter({
        label: row.clName,
        detail: "Flux du CL, tous rattachements confondus",
        next: () => catalog().software(row),
      });
    },
    hide() {
      path = [];
      render();
    },
    reset() {
      model = undefined;
      path = [];
      render();
    },
    route: () => path.map((level) => level.choice.label),
    capture() {
      const saved = path.map((level) => ({ ...level }));
      return () => {
        path = saved.map((level) => ({ ...level }));
        render();
      };
    },
  };
}
