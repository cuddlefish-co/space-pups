export enum PupState {
  WAITING,
  FLYING,
  STUCK,
  WALKING_BACK,
}

export interface StuckPup {
  id: string;
  x: number;
  y: number;
  body: MatterJS.BodyType;
}

export interface ChainLink {
  from: string;
  to: string;
}

export interface SurfaceDef {
  type: "platform" | "asteroid" | "wall";
  x: number;
  y: number;
  width?: number;
  height?: number;
  radius?: number;
  angle?: number;
}

export interface LevelData {
  id: number;
  name: string;
  gravity: { x: number; y: number };
  slingshot: { x: number; y: number };
  pupCount: number;
  origin: { x: number; y: number };
  goal: { x: number; y: number };
  surfaces: SurfaceDef[];
}
