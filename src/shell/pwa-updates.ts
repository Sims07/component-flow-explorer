const APP_SCOPE = "/component-flow-explorer/";
const ACTIVATION = "component-flow-explorer:activate-update:v1";
const TIMEOUT = 30_000;

interface UpdateControls {
  readonly button: HTMLButtonElement;
  readonly status: HTMLElement;
  readonly version: HTMLElement;
  readonly canReload: () => boolean;
}

type Mode = "check" | "install" | "reload";

function bounded<T>(browser: Window, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = browser.setTimeout(() => reject(new Error("PWA update timed out.")), TIMEOUT);
    void work.then(resolve, reject).finally(() => browser.clearTimeout(timer));
  });
}

function waitForWorker(
  browser: Window,
  worker: ServiceWorker,
  completed: readonly ServiceWorkerState[],
  start?: () => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const remove = () => {
      browser.clearTimeout(timer);
      worker.removeEventListener("statechange", changed);
    };
    const changed = () => {
      if (!completed.includes(worker.state) && worker.state !== "redundant") return;
      remove();
      if (worker.state === "redundant") reject(new Error("PWA worker was superseded."));
      else resolve();
    };
    const timer = browser.setTimeout(() => {
      remove();
      reject(new Error("PWA worker did not finish updating."));
    }, TIMEOUT);
    worker.addEventListener("statechange", changed);
    try {
      start?.();
      changed();
    } catch (error) {
      remove();
      reject(error);
    }
  });
}

async function checkRegistration(browser: Window, registration: ServiceWorkerRegistration) {
  let worker = registration.installing;
  const found = () => {
    worker = registration.installing ?? registration.waiting ?? worker;
  };
  registration.addEventListener("updatefound", found);
  try {
    if (!worker) {
      await bounded(browser, registration.update());
      found();
      // Some engines expose the new installing worker in a later event task.
      if (!worker) {
        await new Promise<void>((resolve) => {
          const done = () => {
            browser.clearTimeout(timer);
            registration.removeEventListener("updatefound", done);
            resolve();
          };
          const timer = browser.setTimeout(done, 350);
          registration.addEventListener("updatefound", done);
        });
        found();
      }
    }
    const candidate = worker;
    if (candidate) await waitForWorker(browser, candidate, ["installed", "activating", "activated"]);
    return registration.waiting;
  } finally {
    registration.removeEventListener("updatefound", found);
  }
}

export function mountPwaUpdates(controls: UpdateControls, browser: Window = window): void {
  const { button, status, version, canReload } = controls;
  const stamp = browser.document.querySelector<HTMLMetaElement>(
    'meta[name="component-flow-explorer-version"]',
  )?.content;
  version.textContent = stamp ? "Version " + stamp : "Version locale";
  const location = new URL(browser.location.href);
  const scope = new URL(APP_SCOPE, location);
  const workerUrl = new URL("flow-explorer-sw.js", scope).href;
  const available =
    ["http:", "https:"].includes(location.protocol) &&
    [scope.pathname, scope.pathname + "index.html"].includes(location.pathname) &&
    "serviceWorker" in browser.navigator;
  if (!available) {
    button.disabled = true;
    status.textContent = "La mise à jour est disponible depuis l’adresse de l’application installable.";
    return;
  }

  const container = browser.navigator.serviceWorker;
  let mode: Mode = "check";
  let busy = false;
  let pageController = container.controller;
  const owns = (worker: ServiceWorker | null): worker is ServiceWorker => worker?.scriptURL === workerUrl;

  async function ownRegistration(): Promise<ServiceWorkerRegistration | null> {
    const registration = await container.getRegistration(scope.href);
    if (!registration || registration.scope !== scope.href) return null;
    const workers = [registration.active, registration.installing, registration.waiting].filter(
      (worker) => worker !== null,
    );
    return workers.length && workers.every(owns) ? registration : null;
  }

  function show(next: Mode, message: string) {
    mode = next;
    button.toggleAttribute("data-update-ready", next !== "check");
    button.textContent = {
      check: "Rechercher une mise à jour",
      install: "Installer la mise à jour",
      reload: "Recharger pour terminer",
    }[next];
    status.textContent = message;
  }

  function releaseActive(): boolean {
    const current = container.controller;
    return owns(pageController) && owns(current) && current !== pageController;
  }

  function applyReload() {
    if (canReload()) browser.location.reload();
    else show("reload", "La mise à jour est prête. Termine les opérations en cours, puis recharge.");
  }

  async function check() {
    const registration = await ownRegistration();
    if (releaseActive()) {
      show("reload", "Une nouvelle version est active. Recharge cette fenêtre pour l’utiliser.");
      return;
    }
    if (!registration) {
      show("check", "Les mises à jour ne sont pas encore disponibles dans cette fenêtre. Réessaie.");
      return;
    }
    if (owns(registration.waiting)) {
      show("install", "Une mise à jour est disponible.");
      return;
    }
    if (!browser.navigator.onLine) {
      show("check", "Pas de connexion. Réessaie une fois en ligne.");
      return;
    }
    status.textContent = "Recherche de mise à jour…";
    const waiting = await checkRegistration(browser, registration);
    if (owns(waiting)) show("install", "Une mise à jour est disponible.");
    else if (releaseActive())
      show("reload", "Une nouvelle version est active. Recharge cette fenêtre pour l’utiliser.");
    else show("check", "L’application est à jour.");
  }

  async function install() {
    const registration = await ownRegistration();
    const waiting = registration?.waiting ?? null;
    if (!owns(waiting)) {
      await check();
      return;
    }
    if (!canReload()) {
      show("install", "Termine les opérations en cours avant d’installer la mise à jour.");
      return;
    }
    status.textContent = "Installation de la mise à jour…";
    await waitForWorker(browser, waiting, ["activated"], () => waiting.postMessage({ type: ACTIVATION }));
    applyReload();
  }

  show("check", "");
  button.disabled = false;
  container.addEventListener("controllerchange", () => {
    if (!pageController && owns(container.controller)) pageController = container.controller;
    if (!busy && releaseActive())
      show("reload", "Une nouvelle version est active. Recharge cette fenêtre pour l’utiliser.");
  });
  // Expose an already-downloaded update without starting a network request.
  void ownRegistration()
    .then((registration) => {
      if (!busy && mode === "check" && owns(registration?.waiting ?? null))
        show("install", "Une mise à jour est disponible.");
    })
    .catch(() => undefined);
  button.onclick = async () => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      if (mode === "reload") applyReload();
      else if (mode === "install") await install();
      else await check();
    } catch {
      const reconnect = browser.navigator.onLine
        ? "La recherche ou l’installation a échoué. Réessaie ; tes imports sont conservés."
        : "Pas de connexion. Réessaie une fois en ligne.";
      show("check", reconnect);
    } finally {
      busy = false;
      button.disabled = false;
    }
  };
}
