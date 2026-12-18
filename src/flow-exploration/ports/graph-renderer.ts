import type { ComponentKind } from "../domain/component-kind";

import type { ArchitectureGrid, ArchitecturePlacement } from "../domain/architecture-rules";

export interface RenderNode {
  readonly id: string;
  readonly label: string;
  readonly type: string;
  readonly kind?: ComponentKind;
  readonly architecturePlacement?: ArchitecturePlacement;
  readonly aggregate?: boolean;
  readonly color?: string;
}

export interface RenderEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly label: string;
  readonly exchange: string;
  readonly category: string;
  readonly count?: number;
  readonly alwaysLabel?: boolean;
  readonly color?: string;
}

export interface GraphScene {
  readonly nodes: readonly RenderNode[];
  readonly edges: readonly RenderEdge[];
  readonly layout: "cose" | "breadthfirst" | "circle" | "grid" | "architecture";
  readonly labels: boolean;
  readonly cards?: boolean;
  readonly columns?: "auto" | "always" | false;
  readonly architectureZones?: boolean;
  readonly architectureGrid?: ArchitectureGrid;
}

export type Selection = { readonly kind: "node" | "flow"; readonly id: string };

export type EdgeRouting = "direct" | "orthogonal" | "curved";

export interface GraphRenderer {
  kindIcon(kind: ComponentKind, card?: boolean): string;
  setEdgeRouting(routing: EdgeRouting): void;
  update(scene: GraphScene): void;
  onSelect(callback: (selection: Selection | null) => void): void;
  /** Return true when the workspace handles the double click instead of zoom. */
  onActivateNode?(callback: (id: string) => boolean): void;
  onZoom(callback: (level: number) => void): void;
  highlight(
    selection: Selection | null,
    traceArchitectureCallers?: boolean,
    showOverviewFocus?: boolean,
    openedFlowIds?: readonly string[],
  ): void;
  captureViewport?(): () => void;
  resize(): void;
  fit(): void;
  zoom(factor: number): void;
  png(): Promise<Uint8Array>;
}
