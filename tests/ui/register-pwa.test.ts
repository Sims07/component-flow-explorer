import { expect, it, vi } from "vitest";
import { registerPwa } from "../../src/shell/register-pwa";

it("only registers at the named Pages project path and never at the origin root", async () => {
  const serviceWorker = { getRegistration: vi.fn(async () => undefined), register: vi.fn() };
  for (const entry of [
    "https://example.test/",
    "https://example.test/index.html",
    "https://example.test/sibling/",
    "https://example.test/component-flow-explorer/document.csv",
    "https://example.test/component-flow-explorer/nested/",
    "file:///tmp/component-flow-explorer/index.html",
  ]) {
    await registerPwa(new URL(entry), serviceWorker);
  }
  expect(serviceWorker.getRegistration).not.toHaveBeenCalled();
  expect(serviceWorker.register).not.toHaveBeenCalled();

  const scope = "https://example.test/component-flow-explorer/";
  await registerPwa(new URL(scope + "index.html?initial=1"), serviceWorker);
  expect(serviceWorker.getRegistration).toHaveBeenCalledExactlyOnceWith(scope);
  expect(serviceWorker.register).toHaveBeenCalledExactlyOnceWith(scope + "flow-explorer-sw.js", {
    scope,
    updateViaCache: "none",
  });
});
