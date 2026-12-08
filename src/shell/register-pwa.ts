/** Register only on the current application's own directory and never replace another app's worker. */
export async function registerPwa(
  location: URL,
  serviceWorker: Pick<ServiceWorkerContainer, "getRegistration" | "register">,
): Promise<void> {
  if (location.protocol !== "https:" && location.protocol !== "http:") return;
  if (!location.pathname.endsWith("/") && !location.pathname.endsWith("/index.html")) return;
  const scope = new URL("./", location);
  // Only the Pages project path is installable. The standalone HTML and root preview still work without it.
  if (scope.pathname !== "/component-flow-explorer/") return;
  const worker = new URL("flow-explorer-sw.js", scope);
  const existing = await serviceWorker.getRegistration(scope.href);
  if (
    existing?.scope === scope.href &&
    [existing.active, existing.waiting, existing.installing].some(
      (candidate) => candidate && candidate.scriptURL !== worker.href,
    )
  ) {
    return;
  }
  await serviceWorker.register(worker.href, { scope: scope.href, updateViaCache: "none" });
}
