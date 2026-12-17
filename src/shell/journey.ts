import { mountGuide } from "./guide-panel";
import type { mountGrains } from "./mount-grains";
import type { mountExplorer } from "../flow-exploration/ui/explorer";
import { action, element, renderStats, type Stat } from "../shared/ui/design-system/controls";
import { catalogue, type Hit, type Sources } from "./discovery";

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
    query = document.querySelector<HTMLInputElement>("#discovery-query")!;
  const back = document.querySelector<HTMLButtonElement>("#journey-back")!,
    next = document.querySelector<HTMLButtonElement>("#journey-next")!;
  const explore = get("explore-space"),
    analyse = get("analyse-space");
  // An import can replace both the active scope and its views asynchronously.
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("#file, #ssa-file, #lineage-file"));
  const guard = () => {
    const busy = inputs.some((input) => input.disabled);
    for (const button of [explore, analyse, get("guided"), get("journey-home")])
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
  get("guided").onclick = () => {
    revealGuide();
    guide.start();
  };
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
    const stats: Stat[] = [];
    if (data.macro)
      stats.push(
        [catalog.counts.get("patrimoine") ?? 0, "patrimoines"],
        [data.macro.systems.length, "SSA émetteurs ou récepteurs"],
        [data.macro.graph.flows.length, "échanges SSA"],
      );
    if (data.reference)
      stats.push(
        [catalog.counts.get("ssa") ?? 0, "SSA référencés"],
        [catalog.counts.get("co") ?? 0, "CO"],
        [catalog.counts.get("cl") ?? 0, "CL"],
      );
    if (data.technical)
      stats.push(
        [data.technical.graph.components.length, "composants"],
        [data.technical.graph.flows.length, "flux techniques"],
      );
    renderStats(get("discovery-stats"), stats);
    get("discovery-title").textContent = data.demo
      ? "Découvrir le système d’information · Démonstration"
      : "Découvrir le système d’information";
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
    actions.append(
      action(data.reference ? "Du patrimoine aux flux" : "Découvrir les analyses", () => {
        revealGuide();
        guide.start(Boolean(data.reference));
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
    if (!stats.length) actions.append(element("p", "Importez une source pour commencer."));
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
      if (!seen.size) recent.append(element("h3", "Reprendre mon exploration"));
      seen.add(step.title);
      recent.append(
        action(step.title, () => {
          step.restore();
          sync();
        }),
      );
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
    if (grains.current() === "studio") get("open-studio").click();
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
  get("open-studio").addEventListener("click", () => {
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
    const detail =
      grain === "studio"
        ? ""
        : (root().querySelector(grain === "lineage" ? ".lineage-panel h2" : "aside h3")?.textContent ?? "");
    const title = [label, name, detail.startsWith("Inspecteur") || name === detail ? "" : detail]
      .filter(Boolean)
      .join(" › ");
    const key = home.hidden
      ? JSON.stringify([grain, grain === "technical" ? technical.route() : grains.route()])
      : JSON.stringify(["home", ...guide.route()]);
    return { key, title, label, name };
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
  function paint() {
    back.disabled = !steps.has(index - 1);
    next.disabled = !steps.has(index + 1);
    const studio = grains.current() === "studio",
      mode = analytic(active());
    explore.setAttribute("aria-pressed", String(home.hidden && !studio && !mode));
    analyse.setAttribute("aria-pressed", String(home.hidden && !studio && mode));
    for (const button of views()) button.hidden = analytic(button) !== mode;
    trail.replaceChildren();
    const guided = !home.hidden && guide.route().length > 0;
    get("guided").setAttribute("aria-pressed", String(guided));
    get("journey-home").setAttribute("aria-pressed", String(!home.hidden && !guided));
    if (!home.hidden) return;
    const { label, title } = describe();
    const current = active();
    const parts = title.slice(label.length + (current?.textContent?.length ?? 0) + 3);
    const scope = action(label, () => {
      if (grains.current() === "lineage") views()[0]?.click();
      else {
        views()[0]?.click();
        if (grains.current() === "technical") technical.clearSelection();
      }
    });
    scope.className = "ds-quiet";
    trail.append(element("span", "›"), studio ? element("span", label) : scope);
    if (current) {
      const viewName = current.textContent ?? "";
      const crumb = action(viewName, () => {
        if (grains.current() === "technical") technical.clearSelection();
        else current.click();
      });
      crumb.className = "ds-quiet";
      crumb.setAttribute("aria-label", "Revenir à " + viewName);
      trail.append(element("span", "›"), parts ? crumb : element("span", viewName), element("span", parts));
    }
    trail.scrollLeft = trail.scrollWidth;
    const aside = root().querySelector("aside");
    if (aside) {
      aside.querySelector("[data-inspector-back]")?.remove();
      if (
        !back.disabled &&
        aside.querySelector("h3") &&
        !aside.querySelector("h3")?.textContent?.startsWith("Inspecteur") &&
        !studio
      ) {
        const previous = action("← Retour", () => history.back());
        previous.dataset.inspectorBack = "";
        previous.className = "ds-quiet";
        aside.prepend(previous);
      }
    }
  }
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
