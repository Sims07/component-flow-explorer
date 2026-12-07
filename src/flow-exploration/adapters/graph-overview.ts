import type { Core } from "cytoscape";

interface Bounds {
  x1: number;
  y1: number;
  w: number;
  h: number;
}

export function overviewTransform(bounds: Bounds, width: number, height: number) {
  const scale = Math.min((width - 12) / Math.max(1, bounds.w), (height - 12) / Math.max(1, bounds.h));
  const x = (width - bounds.w * scale) / 2 - bounds.x1 * scale;
  const y = (height - bounds.h * scale) / 2 - bounds.y1 * scale;
  return { scale, x, y };
}

export function attachOverview(core: Core, canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  let pending = false;
  let transform: ReturnType<typeof overviewTransform> | undefined;
  const draw = () => {
    pending = false;
    if (!context) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    const nodes = core.nodes();
    if (!nodes.length) {
      transform = undefined;
      return;
    }
    const bounds = nodes.boundingBox({ includeLabels: false });
    transform = overviewTransform(bounds, width, height);
    const { scale, x, y } = transform;
    const theme = getComputedStyle(canvas);
    context.fillStyle = theme.getPropertyValue("--ds-muted").trim();
    for (const node of nodes) {
      const position = node.position();
      context.fillRect(position.x * scale + x - 1, position.y * scale + y - 1, 3, 3);
    }
    const zoom = core.zoom();
    const pan = core.pan();
    const left = (-pan.x / zoom) * scale + x;
    const top = (-pan.y / zoom) * scale + y;
    const viewWidth = (core.width() / zoom) * scale;
    const viewHeight = (core.height() / zoom) * scale;
    const primary = theme.getPropertyValue("--ds-primary").trim();
    context.fillStyle = primary;
    context.globalAlpha = 0.12;
    context.fillRect(left, top, viewWidth, viewHeight);
    context.globalAlpha = 1;
    context.strokeStyle = primary;
    context.lineWidth = 2;
    context.strokeRect(left, top, viewWidth, viewHeight);
  };
  const refresh = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(draw);
  };
  core.on("viewport position resize", refresh);
  canvas.parentElement?.addEventListener("click", (event) => {
    if (!transform || !core.nodes().length) return;
    if (event.detail === 0) {
      core.center();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((event.clientY - rect.top) * canvas.height) / rect.height;
    const modelX = (x - transform.x) / transform.scale;
    const modelY = (y - transform.y) / transform.scale;
    core.pan({ x: core.width() / 2 - modelX * core.zoom(), y: core.height() / 2 - modelY * core.zoom() });
  });
  return refresh;
}
