export interface RenderNode {
  readonly id: string;
  readonly label: string;
  readonly type: string;
}

export interface RenderEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly label: string;
  readonly exchange: string;
  readonly category: string;
}

export interface GraphScene {
  readonly nodes: readonly RenderNode[];
  readonly edges: readonly RenderEdge[];
  readonly layout: "cose" | "breadthfirst" | "circle";
  readonly labels: boolean;
}

export type Selection = { readonly kind: "node" | "flow"; readonly id: string };

export interface GraphRenderer {
  update(scene: GraphScene): void;
  onSelect(callback: (selection: Selection | null) => void): void;
  onZoom(callback: (level: number) => void): void;
  fit(): void;
  zoom(factor: number): void;
  png(): Promise<Uint8Array>;
}
