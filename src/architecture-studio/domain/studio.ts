import { isComponentState, type ComponentState } from "./component-state";

export interface StudioGroup {
  readonly label: string;
  readonly components: readonly string[];
}

interface StudioPositioned {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly componentStates?: Readonly<Record<string, ComponentState>>;
}

export interface StudioSsa extends StudioPositioned {
  readonly kind: "ssa";
  readonly sourceId: string;
  readonly groups: readonly StudioGroup[];
  readonly collapsed: boolean;
}

export interface StudioItem extends StudioPositioned {
  readonly kind: "component" | "note";
}

export type StudioNode = StudioSsa | StudioItem;

export interface Anchor {
  readonly x: number;
  readonly y: number;
}

function validAnchor(value: unknown) {
  if (value === undefined) return true;
  if (!record(value)) return false;
  const { x, y } = value;
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    x >= 0 &&
    x <= 1 &&
    y >= 0 &&
    y <= 1 &&
    (x === 0 || x === 1 || y === 0 || y === 1)
  );
}

export interface StudioCoordinate {
  readonly x: number;
  readonly y: number;
}

function coordinate(value: unknown): value is StudioCoordinate {
  return record(value) && finitePosition(value.x) && finitePosition(value.y);
}

export const plannedFlowStates = ["Existant", "Futur", "À supprimer", "Modifié"] as const;
export type PlannedFlowState = (typeof plannedFlowStates)[number];

export function isPlannedFlowState(value: unknown): value is PlannedFlowState {
  return plannedFlowStates.some((state) => state === value);
}

export interface StudioEdge {
  readonly waypoints?: readonly StudioCoordinate[];
  readonly labelOffset?: StudioCoordinate;
  readonly state?: string;
  readonly plannedState?: PlannedFlowState;
  readonly start?: Anchor;
  readonly end?: Anchor;
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly label: string;
  readonly kind: "imported" | "manual";
  readonly offsetX?: number;
}

export type StudioFlow = Omit<
  StudioEdge,
  "kind" | "offsetX" | "start" | "end" | "waypoints" | "labelOffset" | "plannedState"
>;

export interface StudioBoard {
  readonly version: 1;
  readonly title: string;
  readonly nodes: readonly StudioNode[];
  readonly edges: readonly StudioEdge[];
}

export function createStudioBoard(title = "Nouveau schéma"): StudioBoard {
  return { version: 1, title: key(title) ? title.trim() : "Nouveau schéma", nodes: [], edges: [] };
}

export const MAX_STUDIO_OFFSET = 400;

const MAX_NODES = 500;
const MAX_EDGES = 2000;
const MAX_CHILDREN = 5000;
const MAX_SAVE = 2_000_000;
const finitePosition = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1_000_000;
const key = (value: unknown): value is string => typeof value === "string" && value.length <= 2048 && !!value.trim();
const label = (value: unknown): value is string => typeof value === "string" && value.length <= 2048;
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function group(value: unknown): value is StudioGroup {
  return (
    record(value) &&
    label(value.label) &&
    Array.isArray(value.components) &&
    value.components.length <= MAX_CHILDREN &&
    value.components.every(key)
  );
}

function node(value: unknown): value is StudioNode {
  return (
    record(value) &&
    key(value.id) &&
    key(value.label) &&
    finitePosition(value.x) &&
    finitePosition(value.y) &&
    (value.componentStates === undefined ||
      (value.kind !== "note" &&
        record(value.componentStates) &&
        Object.keys(value.componentStates).length <= MAX_CHILDREN + 1 &&
        Object.entries(value.componentStates).every(([id, state]) => id.length <= 13000 && isComponentState(state)))) &&
    (value.kind === "note" ||
      value.kind === "component" ||
      (value.kind === "ssa" &&
        key(value.sourceId) &&
        typeof value.collapsed === "boolean" &&
        Array.isArray(value.groups) &&
        value.groups.length <= MAX_CHILDREN &&
        value.groups.every(group) &&
        value.groups.reduce((total, item) => total + item.components.length, value.groups.length) <= MAX_CHILDREN))
  );
}

function validOffset(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= MAX_STUDIO_OFFSET;
}

function edge(value: unknown): value is StudioEdge {
  return (
    record(value) &&
    (value.waypoints === undefined ||
      (Array.isArray(value.waypoints) && value.waypoints.length <= 100 && value.waypoints.every(coordinate))) &&
    (value.labelOffset === undefined || coordinate(value.labelOffset)) &&
    (value.state === undefined || label(value.state)) &&
    (value.plannedState === undefined || isPlannedFlowState(value.plannedState)) &&
    validAnchor(value.start) &&
    validAnchor(value.end) &&
    key(value.id) &&
    key(value.source) &&
    key(value.target) &&
    label(value.label) &&
    (value.offsetX === undefined || validOffset(value.offsetX)) &&
    (value.kind === "imported" || value.kind === "manual")
  );
}

function allowedEdge(
  source: StudioNode | undefined,
  target: StudioNode | undefined,
  kind: StudioEdge["kind"],
): boolean {
  if (!source || !target || source.id === target.id || source.kind === "note" || target.kind === "note") return false;
  return kind === "manual" || (source.kind === "ssa" && target.kind === "ssa");
}

export function serializeStudioBoard(board: StudioBoard): string {
  return JSON.stringify(board);
}

export function readStudioBoard(raw: string): StudioBoard | null {
  if (raw.length > MAX_SAVE) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !record(value) ||
    value.version !== 1 ||
    !key(value.title) ||
    !Array.isArray(value.nodes) ||
    value.nodes.length > MAX_NODES ||
    !value.nodes.every(node) ||
    !Array.isArray(value.edges) ||
    value.edges.length > MAX_EDGES ||
    !value.edges.every(edge)
  )
    return null;
  const nodes = new Map<string, StudioNode>();
  const sourceIds = new Set<string>();
  for (const item of value.nodes) {
    if (nodes.has(item.id)) return null;
    nodes.set(item.id, item);
    if (item.kind === "ssa") {
      if (sourceIds.has(item.sourceId)) return null;
      sourceIds.add(item.sourceId);
    }
  }
  const edgeIds = new Set<string>();
  for (const item of value.edges) {
    if (edgeIds.has(item.id) || !allowedEdge(nodes.get(item.source), nodes.get(item.target), item.kind)) return null;
    edgeIds.add(item.id);
  }
  return { version: 1, title: value.title, nodes: value.nodes, edges: value.edges };
}

/** Read rejects malformed snapshots; invalid edit inputs leave the board unchanged. */
export function renameStudioBoard(board: StudioBoard, title: string): StudioBoard {
  return key(title) && board.title !== title.trim() ? { ...board, title: title.trim() } : board;
}

export function setStudioComponentState(
  board: StudioBoard,
  id: string,
  component: string,
  state: ComponentState | undefined,
): StudioBoard {
  const target = board.nodes.find((item) => item.id === id);
  if (!target || target.kind === "note" || target.componentStates?.[component] === state) return board;
  const states = { ...target.componentStates };
  if (state !== undefined) states[component] = state;
  else delete states[component];
  return {
    ...board,
    nodes: board.nodes.map((item) => (item === target ? { ...item, componentStates: states } : item)),
  };
}

function copyGroups(groups: readonly StudioGroup[]): StudioGroup[] {
  return groups.map((group) => ({ label: group.label, components: [...group.components] }));
}

export function replaceStudioGroups(board: StudioBoard, id: string, groups: readonly StudioGroup[]): StudioBoard {
  const item = board.nodes.find((item) => item.id === id);
  if (!item || item.kind !== "ssa") return board;
  const next = { ...item, groups };
  if (!node(next)) return board;
  return {
    ...board,
    nodes: board.nodes.map((item) => (item.id === id ? { ...next, groups: copyGroups(groups) } : item)),
  };
}

function addNode(board: StudioBoard, item: StudioNode): StudioBoard {
  if (board.nodes.length >= MAX_NODES || !node(item) || board.nodes.some((old) => old.id === item.id)) return board;
  return { ...board, nodes: [...board.nodes, item] };
}

export function addSsa(board: StudioBoard, input: Omit<StudioSsa, "kind" | "collapsed">): StudioBoard {
  if (board.nodes.some((item) => item.kind === "ssa" && item.sourceId === input.sourceId)) return board;
  return addNode(board, {
    ...input,
    kind: "ssa",
    collapsed: true,
    groups: copyGroups(input.groups),
  });
}

export function addStudioItem(board: StudioBoard, item: StudioItem): StudioBoard {
  return addNode(board, { ...item });
}

export function moveStudioNode(board: StudioBoard, id: string, x: number, y: number): StudioBoard {
  if (!finitePosition(x) || !finitePosition(y)) return board;
  const current = board.nodes.find((item) => item.id === id);
  if (!current || (current.x === x && current.y === y)) return board;
  return { ...board, nodes: board.nodes.map((item) => (item.id === id ? { ...item, x, y } : item)) };
}

export function toggleStudioSsa(board: StudioBoard, id: string): StudioBoard {
  if (!board.nodes.some((item) => item.id === id && item.kind === "ssa")) return board;
  return {
    ...board,
    nodes: board.nodes.map((item) =>
      item.id === id && item.kind === "ssa" ? { ...item, collapsed: !item.collapsed } : item,
    ),
  };
}

export function removeStudioNode(board: StudioBoard, id: string): StudioBoard {
  return {
    ...board,
    nodes: board.nodes.filter((item) => item.id !== id),
    edges: board.edges.filter((item) => item.source !== id && item.target !== id),
  };
}

export function putStudioEdge(board: StudioBoard, input: StudioEdge): StudioBoard {
  if (
    !edge(input) ||
    !allowedEdge(
      board.nodes.find((item) => item.id === input.source),
      board.nodes.find((item) => item.id === input.target),
      input.kind,
    )
  )
    return board;
  const current = board.edges.find((item) => item.id === input.id);
  if (current && current.kind !== input.kind) return board;
  if (!current && board.edges.length >= MAX_EDGES) return board;
  const item = { ...input };
  return {
    ...board,
    edges: current ? board.edges.map((old) => (old.id === item.id ? item : old)) : [...board.edges, item],
  };
}

export function moveStudioEdge(board: StudioBoard, id: string, offsetX: number): StudioBoard {
  const edge = board.edges.find((item) => item.id === id);
  if (!edge || !validOffset(offsetX) || (edge.offsetX ?? 0) === offsetX) return board;
  return putStudioEdge(board, { ...edge, offsetX });
}

export function removeStudioEdge(board: StudioBoard, id: string): StudioBoard {
  return { ...board, edges: board.edges.filter((item) => item.id !== id) };
}

export function suggestStudioEdges(board: StudioBoard, flows: readonly StudioFlow[]): StudioEdge[] {
  const sources = new Map<string, string>();
  for (const item of board.nodes) if (item.kind === "ssa") sources.set(item.sourceId, item.id);
  const items = new Map<string, StudioEdge>();
  for (const flow of flows) {
    const source = sources.get(flow.source);
    const target = sources.get(flow.target);
    if (!source || !target || source === target || !key("imported:" + flow.id) || !key(flow.id) || !label(flow.label))
      continue;
    const id = "imported:" + flow.id;
    if (!items.has(id))
      items.set(id, {
        id,
        source,
        target,
        label: flow.label,
        kind: "imported",
        ...(flow.state ? { state: flow.state } : {}),
      });
  }
  return [...items.values()];
}
