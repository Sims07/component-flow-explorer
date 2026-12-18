import { mountGuide } from "./guide-panel";
import type { mountGrains } from "./mount-grains";
import type { mountExplorer } from "../flow-exploration/ui/explorer";
import { action, element } from "../shared/ui/design-system/controls";
import { catalogue, type Hit, type Sources } from "./discovery";
import { renderWorkspaces, renderSourceOverview } from "./discovery-home";

interface Step {
  key: string;
  title: string;
  restore: () => void;
  home: boolean;
}
const analysis = new Set(["impact", "dsm", "metrics", "security", "middleware", "volume"]);
function capturePanel(root: HTMLElement) {
  const sorts = Array.from(
    root.querySelectorAll<HTMLTableCellElement>("th[aria-sort]"),
    (th) => [th.cellIndex, th.getAttribute("aria-sort")] as const,
  );
  const selector =
    ".ds-views, #table, aside, .ssa-view, .lineage-panel, .ds-scorecard, .ds-table-scroll, #discovery-results";
  const offsets = Array.from(root.querySelectorAll(selector), (node) => [node.scrollLeft, node.scrollTop] as const);
  const top = window.scrollY;
  return () => {
    root.querySelectorAll<HTMLTableElement>("table:has(th[aria-sort])").forEach((table, i) => {
      const order = sorts[i];
      if (!order) return;
      const header = table.tHead?.rows[0]?.cells[order[0]];
      for (let j = 0; j < 2 && header && header.getAttribute("aria-sort") !== order[1]; j++)
        header.querySelector("button")?.click();
    });
    root.querySelectorAll(selector).forEach((node, i) => {
      const pos = offsets[i];
      if (pos) {
        node.scrollLeft = pos[0];
        node.scrollTop = pos[1];
      }
    });
    window.scrollTo(0, top);
  };
}
export function mountJourney(
  grains: ReturnType<typeof mountGrains>,
  technical: ReturnType<typeof mountExplorer>,
  sources: () => Sources,
) {
  const get = (id: string) => document.getElementById(id)!;
  const home = get("discovery"),
    trail = get("trail"),
    journey = get("journey"),
    controls = get("journey-controls"),
    query = document.querySelector<HTMLInputElement>("#discovery-query")!;
  const back = document.querySelector<HTMLButtonElement>("#journey-back")!,
    next = document.querySelector<HTMLButtonElement>("#journey-next")!;
  const explore = get("explore-space"),
    analyse = get("analyse-space"),
    composer = get("open-studio");
  // An import can replace both the active scope and its views asynchronously.
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("#file, #ssa-file, #lineage-file"));
  function startGuide() {
    revealGuide();
    guide.start();
  }
  renderWorkspaces(get("discovery-workspaces"), (id) => (id === "guided" ? startGuide() : get(id).click()));
  const guard = () => {
    const busy = inputs.some((input) => input.disabled);
    for (const button of [explore, analyse, get("journey-home"), ...home.querySelectorAll("[data-workspace-target]")])
      button.toggleAttribute("disabled", busy);
  };
  const observer = new MutationObserver(guard);
  for (const input of inputs) observer.observe(input, { attributeFilter: ["disabled"] });
  guard();
  const steps = new Map<number, Step>();
  let index = 0,
    restoring = false;
  let session = crypto.randomUUID();
  let catalog: ReturnType<typeof catalogue> | undefined;
  const root = () =>
    get(
      {
        technical: "technical-app",
        ssa: "ssa-app",
        patrimoine: "ssa-app",
        lineage: "lineage-app",
        studio: "studio-app",
      }[grains.current()],
    );
  const guide = mountGuide(get("guide-panel"), sources, (hit) => {
    open(hit);
    const target =
      hit.kind === "middleware" ? get("view-title") : root().querySelector<HTMLElement>("aside, .lineage-panel h2");
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: "nearest" });
    }
  });
  function revealGuide() {
    home.hidden = false;
    get("discovery-main").hidden = true;
  }
  grains.onSoftware((row) => {
    revealGuide();
    guide.fromCl(row);
  });
  function open(hit: Pick<Hit, "kind" | "id" | "co">) {
    home.hidden = true;
    const { kind, id } = hit;
    if (kind === "flow" || kind === "node" || kind === "middleware") {
      grains.choose("technical");
      technical.open(kind, id);
    } else if (kind === "system" || kind === "exchange" || kind === "patrimoine")
      grains.openMacro(id, kind === "exchange", kind === "patrimoine");
    else grains.openReference(kind === "co" ? "ssa" : kind, id, hit.co);
  }
  function results() {
    const matches = catalog?.search(query.value) ?? [];
    const output = get("discovery-results");
    output.replaceChildren();
    get("result-count").textContent = query.value.trim()
      ? matches.length + " résultat(s)" + (matches.length > 40 ? " · 40 premiers affichés, précisez la recherche" : "")
      : "";
    for (const { hit, label } of matches.slice(0, 40)) output.append(action(label, () => open(hit)));
  }
  query.oninput = results;
  function showHome(value = "") {
    guide.hide();
    get("discovery-main").hidden = false;
    const data = sources();
    catalog ??= catalogue(data);
    const overview = get("discovery-stats");
    renderSourceOverview(overview, data, catalog.counts);
    get("discovery-overview").hidden = !overview.childElementCount;
    get("discovery-title").textContent = data.demo
      ? "Explorer votre système d’information · Démonstration"
      : "Explorer votre système d’information";
    const actions = get("discovery-actions");
    actions.replaceChildren();
    function shortcut(label: string, run: () => void) {
      actions.append(
        action(label, () => {
          home.hidden = true;
          run();
        }),
      );
    }
    if (data.reference)
      actions.append(
        action("Du patrimoine aux flux", () => {
          revealGuide();
          guide.start(true);
        }),
      );
    if (data.macro)
      shortcut("Découvrir les patrimoines", () => {
        grains.choose("patrimoine");
        views()[0]?.click();
      });
    if (data.reference)
      shortcut("Explorer une application", () => {
        grains.choose("lineage");
        views()[0]?.click();
      });
    if (data.technical) {
      shortcut("Voir l’architecture", () => technicalView("architecture"));
      shortcut("Étudier un impact", () => technicalView("impact"));
      shortcut("Examiner les cycles", () => technicalView("metrics"));
    }
    if (!overview.childElementCount) actions.append(element("p", "Importez une source pour commencer."));
    actions.append(
      action("Ouvrir les sources", () => {
        setTimeout(() => get("source-start-button").click(), 0);
      }),
    );
    const recent = get("recent");
    recent.replaceChildren();
    const seen = new Set<string>();
    for (const [i, step] of [...steps].reverse()) {
      if (i > index || step.home || seen.has(step.title)) continue;
      if (!seen.size) {
        const heading = element("h2", "Reprendre mon exploration");
        heading.className = "ds-section-title";
        recent.append(heading);
      }
      seen.add(step.title);
      const resume = action(step.title, () => {
        step.restore();
        sync();
      });
      resume.className = "ds-recent-link";
      const arrow = element("span", "›");
      arrow.setAttribute("aria-hidden", "true");
      resume.append(arrow);
      recent.append(resume);
      if (seen.size === 5) break;
    }
    home.hidden = false;
    query.value = value;
    results();
    query.focus();
  }
  function technicalView(view: string) {
    grains.choose("technical");
    document.querySelector<HTMLButtonElement>('[data-view="' + view + '"]')?.click();
  }
  const views = () => Array.from(root().querySelectorAll<HTMLButtonElement>(".ds-views button"));
  const active = () => views().find((button) => button.getAttribute("aria-pressed") === "true");
  const analytic = (button?: HTMLButtonElement) =>
    analysis.has(button?.dataset.view ?? button?.dataset.macroView ?? "");
  function space(analyzing: boolean) {
    home.hidden = true;
    grains.leaveStudio();
    if (analyzing && grains.current() === "lineage") {
      const data = sources();
      if (!data.macro && !data.technical) {
        setTimeout(() => get("source-start-button").click(), 0);
        return;
      }
      grains.choose(data.macro ? "ssa" : "technical");
    }
    if (analytic(active()) !== analyzing) {
      const destination = active()?.dataset.view === "groups" ? "dsm" : "impact";
      const target = analyzing
        ? views().find((button) => (button.dataset.view ?? button.dataset.macroView) === destination)
        : views().find((button) => !analytic(button));
      if (target) {
        target.hidden = false;
        if (!analyzing || !grains.analyzeSelection()) target.click();
      }
    }
  }
  explore.onclick = () => space(false);
  analyse.onclick = () => space(true);
  composer.addEventListener("click", () => {
    home.hidden = true;
  });
  get("journey-home").onclick = () => showHome();
  back.onclick = () => history.back();
  next.onclick = () => history.forward();
  function describe() {
    const grain = grains.current();
    const label =
      grain === "studio"
        ? "Composer"
        : (document.querySelector("#exploration-scope option:checked")?.textContent?.trim() ?? "");
    const name = active()?.textContent ?? "";
    const inspectorTitle =
      grain === "studio"
        ? ""
        : (root().querySelector(grain === "lineage" ? ".lineage-stack > h3" : "aside h3")?.textContent ?? "");
    const detail = inspectorTitle.startsWith("Inspecteur") || name === inspectorTitle ? "" : inspectorTitle;
    const title = [label, name, detail].filter(Boolean).join(" › ");
    const key = home.hidden
      ? JSON.stringify([grain, grain === "technical" ? technical.route() : grains.route()])
      : JSON.stringify(["home", ...guide.route()]);
    return { key, title, label, name, detail };
  }
  // Only an opaque session identifier and a cursor enter browser history.
  // Restorers hold local view state, never serialized imports or editable studio drawings.
  function snapshot(): Step {
    const { key, title } = describe();
    const isHome = !home.hidden,
      value = query.value;
    const panel = capturePanel(isHome ? home : root());
    const restoreGuide = guide.capture(),
      guided = isHome && guide.route().length > 0;
    const restoreGrain = grains.capture();
    const restoreTech = grains.current() === "technical" ? technical.capture() : undefined;
    return {
      key,
      title,
      home: isHome,
      restore() {
        restoring = true;
        try {
          home.hidden = true;
          restoreGrain();
          restoreTech?.();
          if (guided) {
            revealGuide();
            restoreGuide();
          } else if (isHome) showHome(value);
          paint();
          panel();
        } finally {
          restoring = false;
        }
      },
    };
  }
  const desktop = window.matchMedia?.("(min-width: 1150px)");
  const datasetShell = get("exploration-dataset-shell");
  const scopeControl = get("dataset-scope-control");
  const overview = get("technical-overview");
  const technicalTools = get("technical-navigation-tools");
  const technicalContext = get("technical-context");
  const standardJourneyHost = journey.parentElement!;
  const discovery = get("discovery");

  function placeWorkspaceChrome(technicalDesktop: boolean) {
    const changed = datasetShell.hasAttribute("data-technical-desktop") !== technicalDesktop;
    datasetShell.toggleAttribute("data-technical-desktop", technicalDesktop);
    const scopeHost = technicalDesktop ? technicalTools : get("dataset-heading");
    if (scopeControl.parentElement !== scopeHost) scopeHost.append(scopeControl);
    const summaryHost = technicalDesktop ? get("technical-summary-slot") : get("dataset-overview");
    if (overview.parentElement !== summaryHost) summaryHost.append(overview);
    if (technicalDesktop) {
      if (journey.parentElement !== technicalContext) technicalContext.append(journey);
    } else if (journey.parentElement !== standardJourneyHost) standardJourneyHost.insertBefore(journey, discovery);
    if (changed && grains.current() === "technical") technical.syncViewport();
  }

  function paint() {
    back.disabled = !steps.has(index - 1);
    next.disabled = !steps.has(index + 1);
    const studio = grains.current() === "studio",
      mode = analytic(active()),
      guided = !home.hidden && guide.route().length > 0;
    explore.setAttribute("aria-pressed", String(guided || (home.hidden && !studio && !mode)));
    analyse.setAttribute("aria-pressed", String(home.hidden && !studio && mode));
    composer.setAttribute("aria-pressed", String(home.hidden && studio));
    get("studio-heading").hidden = !home.hidden || !studio;
    for (const button of views()) button.hidden = analytic(button) !== mode;
    trail.replaceChildren();
    get("journey-home").setAttribute("aria-pressed", String(!home.hidden && !guided));
    const technicalDesktop = desktop?.matches === true && home.hidden && grains.current() === "technical";
    placeWorkspaceChrome(technicalDesktop);
    const guideTrail = guided ? get("guide-panel").querySelector("nav") : null;
    const controlsHost = guideTrail ?? (technicalDesktop ? technicalTools : journey);
    if (controls.parentElement !== controlsHost) controlsHost.prepend(controls);
    controls.hidden = !technicalDesktop && ((!guided && (!home.hidden || studio)) || (back.disabled && next.disabled));
    journey.hidden = !home.hidden || studio;
    if (!home.hidden) return;
    const { label, name, detail } = describe();
    const current = active();
    get("workspace-title").textContent = name || label;
    if (!studio && detail && current) {
      const scope = action(label, () => {
        views()[0]?.click();
        if (grains.current() === "technical") technical.clearSelection();
      });
      scope.className = "ds-quiet";
      const crumb = action(name, () => {
        if (grains.current() === "technical") technical.clearSelection();
        else current.click();
      });
      crumb.className = "ds-quiet";
      crumb.setAttribute("aria-label", "Revenir à " + name);
      trail.append(element("span", "›"), scope, element("span", "›"), crumb, element("span", "› " + detail));
    }
    // Keep an unselected overview compact. The browser still has the full
    // history; in-app arrows only accompany a real breadcrumb or guide.
    journey.hidden = studio || !trail.childElementCount;
    trail.scrollLeft = trail.scrollWidth;
  }
  desktop?.addEventListener("change", paint);
  function sync() {
    if (restoring) return;
    const key = describe().key;
    if (steps.get(index)?.key !== key) {
      for (const i of steps.keys()) if (i > index) steps.delete(i);
      history.pushState({ session, index: ++index }, "");
      steps.delete(index - 40);
    }
    steps.set(index, snapshot());
    paint();
  }
  function reset() {
    guide.reset();
    catalog = undefined;
    query.value = "";
    get("discovery-results").replaceChildren();
    get("recent").replaceChildren();
    get("discovery-stats").replaceChildren();
    steps.clear();
    index = 0;
    session = crypto.randomUUID();
    history.replaceState({ session, index }, "");
    home.hidden = true;
    steps.set(index, snapshot());
    paint();
  }
  window.addEventListener("popstate", (event) => {
    const state = event.state;
    const step = state?.session === session ? steps.get(state.index) : undefined;
    if (step) {
      index = state.index;
      step.restore();
    } else if (state?.session) {
      reset();
      showHome();
      steps.set(index, snapshot());
      paint();
    }
  });
  history.scrollRestoration = "manual";
  let pending = false;
  function queue() {
    if (pending || restoring) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      sync();
    });
  }
  for (const type of ["click", "change", "explorationchange"]) document.addEventListener(type, queue);
  function remember() {
    if (!restoring && steps.get(index)?.key === describe().key) steps.set(index, snapshot());
  }
  document.addEventListener("pointerdown", remember, true);
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Enter" || event.key === " ") remember();
    },
    true,
  );
  let timer = 0;
  function defer() {
    clearTimeout(timer);
    timer = window.setTimeout(remember, 150);
  }
  for (const type of ["input", "scroll", "wheel", "pointerup"]) document.addEventListener(type, defer, true);
  reset();
  return reset;
}
