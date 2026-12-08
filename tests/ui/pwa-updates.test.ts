// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountPwaUpdates } from "../../src/shell/pwa-updates";

const origin = "https://example.test";
const location = origin + "/component-flow-explorer/";
const script = location + "flow-explorer-sw.js";

class WorkerDouble extends EventTarget {
  constructor(
    public state: ServiceWorkerState,
    public scriptURL = script,
  ) {
    super();
  }
  postMessage = vi.fn<(message: unknown) => void>();
  become(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class RegistrationDouble extends EventTarget {
  scope = location;
  active: WorkerDouble | null = new WorkerDouble("activated");
  waiting: WorkerDouble | null = null;
  installing: WorkerDouble | null = null;
  update = vi.fn<() => Promise<RegistrationDouble>>(async () => this);
}

function session(href = location) {
  const button = document.createElement("button");
  const status = document.createElement("p");
  const version = document.createElement("p");
  const registration = new RegistrationDouble();
  const navigator = {
    onLine: true,
    serviceWorker: Object.assign(new EventTarget(), {
      getRegistration: vi.fn<() => Promise<RegistrationDouble | undefined>>(async () => registration),
      controller: registration.active,
    }),
  };
  const reload = vi.fn();
  const canReload = vi.fn(() => true);
  const browser = {
    document,
    navigator,
    location: { href, reload },
    setTimeout,
    clearTimeout,
  } as unknown as Window;
  return {
    registration,
    navigator,
    reload,
    canReload,
    button,
    status,
    version,
    mount() {
      mountPwaUpdates({ button, status, version, canReload }, browser);
    },
  };
}

beforeEach(() => {
  document.head.innerHTML = '<meta name="component-flow-explorer-version" content="0.3.0+123abcd">';
});

describe("scoped PWA updater", () => {
  it("shows the built version and checks for updates without reloading", async () => {
    const app = session();
    app.mount();
    expect(app.version.textContent).toBe("Version 0.3.0+123abcd");
    app.button.click();
    expect(app.button.disabled).toBe(true);
    await vi.waitFor(() => expect(app.status.textContent).toBe("L’application est à jour."));
    expect(app.registration.update).toHaveBeenCalledOnce();
    expect(app.reload).not.toHaveBeenCalled();
  });

  it("waits for a late install, requires separate approval, and rechecks the guard before reloading", async () => {
    const app = session();
    const update = new WorkerDouble("installing");
    app.registration.update.mockImplementationOnce(async () => {
      setTimeout(() => {
        app.registration.installing = update;
        app.registration.dispatchEvent(new Event("updatefound"));
        setTimeout(() => {
          app.registration.installing = null;
          app.registration.waiting = update;
          update.become("installed");
        }, 15);
      }, 15);
      return app.registration;
    });
    update.postMessage.mockImplementation(() => {
      setTimeout(() => {
        app.navigator.serviceWorker.controller = update;
        app.navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
        app.canReload.mockReturnValue(false);
        update.become("activated");
      }, 10);
    });

    app.mount();
    app.button.click();
    await vi.waitFor(() => expect(app.button.textContent).toBe("Installer la mise à jour"));
    expect(update.postMessage).not.toHaveBeenCalled();
    app.canReload.mockReturnValue(false);
    app.button.click();
    await vi.waitFor(() => expect(app.status.textContent).toContain("Termine les opérations"));
    expect(update.postMessage).not.toHaveBeenCalled();
    app.canReload.mockReturnValue(true);
    app.button.click();
    await vi.waitFor(() => expect(app.button.textContent).toBe("Recharger pour terminer"));
    expect(update.postMessage).toHaveBeenCalledWith({ type: "component-flow-explorer:activate-update:v1" });
    expect(app.reload).not.toHaveBeenCalled();
    app.canReload.mockReturnValue(true);
    app.button.click();
    expect(app.reload).toHaveBeenCalledOnce();
  });

  it("never automatically reloads another tab or sends commands to a same-origin neighbor", async () => {
    const app = session();
    app.mount();
    app.navigator.serviceWorker.controller = new WorkerDouble("activated");
    app.navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
    expect(app.button.textContent).toBe("Recharger pour terminer");
    expect(app.reload).not.toHaveBeenCalled();

    const neighborScope = session(origin + "/neighbor/");
    neighborScope.mount();
    expect(neighborScope.button.disabled).toBe(true);
    expect(neighborScope.navigator.serviceWorker.getRegistration).not.toHaveBeenCalled();

    const neighborRegistration = session();
    const unrelatedWorker = new WorkerDouble("installed", location + "unrelated-worker.js");
    neighborRegistration.registration.waiting = unrelatedWorker;
    neighborRegistration.mount();
    neighborRegistration.button.click();
    await vi.waitFor(() => expect(neighborRegistration.status.textContent).toContain("pas encore disponibles"));
    expect(neighborRegistration.registration.update).not.toHaveBeenCalled();
    expect(unrelatedWorker.postMessage).not.toHaveBeenCalled();
  });

  it("reports offline or failed checks without losing the current version", async () => {
    const app = session();
    app.navigator.onLine = false;
    app.mount();
    app.button.click();
    await vi.waitFor(() => expect(app.status.textContent).toContain("Pas de connexion"));
    expect(app.registration.update).not.toHaveBeenCalled();
    app.navigator.onLine = true;
    app.registration.update.mockRejectedValueOnce(new Error("Échec réseau"));
    app.button.click();
    await vi.waitFor(() => expect(app.status.textContent).toContain("tes imports sont conservés"));
    expect(app.version.textContent).toBe("Version 0.3.0+123abcd");
    expect(app.reload).not.toHaveBeenCalled();
  });

  it("exposes a previously downloaded update on launch and reloads after activation with permission", async () => {
    const app = session();
    const waiting = new WorkerDouble("installed");
    app.registration.waiting = waiting;
    waiting.postMessage.mockImplementationOnce(() => waiting.become("activated"));
    app.mount();
    await vi.waitFor(() => expect(app.button.textContent).toBe("Installer la mise à jour"));
    app.button.click();
    await vi.waitFor(() => expect(app.reload).toHaveBeenCalledOnce());
  });
});
