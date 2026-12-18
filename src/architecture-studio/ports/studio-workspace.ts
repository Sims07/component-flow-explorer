import type { StudioBoard, StudioEdge } from "../domain/studio";

export interface StudioDocument {
  readonly id: string;
  readonly board: StudioBoard;
}

export interface StudioWorkspace {
  readonly activeId: string;
  readonly documents: readonly StudioDocument[];
}

export interface StudioWorkspaceStore {
  load(): StudioWorkspace | null;
  save(workspace: StudioWorkspace): void;
}

export interface DiagramShape {
  readonly id: string;
  readonly label: string;
  readonly kind: "ssa" | "co" | "cl" | "component" | "note";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly parentId?: string;
  readonly coLabel?: string;
  readonly paint?: { readonly border: string; readonly background: string };
}

export interface StudioPoint {
  readonly x: number;
  readonly y: number;
}
export interface RoutedStudioEdge extends StudioEdge {
  readonly strokeColor?: string;
  readonly points?: readonly StudioPoint[];
}

export type StudioExport = (title: string, shapes: readonly DiagramShape[], edges: readonly RoutedStudioEdge[]) => void;
