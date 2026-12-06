import type { BladeId, UpgradeId } from './constants';
import type { RunMode } from './runModes';

export type PersonKind = 'normal' | 'child' | 'group' | 'idol' | 'fan' | 'guide' | 'tourist' | 'parader';
export type PersonState =
  | 'queue'
  | 'boarding'
  | 'riding'
  | 'exiting'
  | 'flung'
  | 'stunned'
  | 'parachuting'
  | 'gone';

export interface Person {
  id: number;
  kind: PersonKind;
  variant: number;
  value: number;
  feeMul: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  state: PersonState;
  tx: number;
  ty: number;
  speed: number;
  phase: number;
  moving: boolean;
  comp: number;
  rel: number;
  rad: number;
  t: number;
  rot: number;
  alpha: number;
  scale: number;
  groupSize: number;
  spinDir: number;
  portal: number;
  exitStage: number;
  inside: boolean;
  jx: number;
  jy: number;
}

export interface Vehicle {
  kind: 'bus' | 'tram';
  x: number;
  y: number;
  dir: number;
  speed: number;
  phase: 'arrive' | 'stop' | 'leave';
  t: number;
  unloadLeft: number;
  unloadT: number;
  len: number;
  w: number;
  h: number;
  stopX: number;
  cars: number;
}

export type ActorKind = 'courier' | 'robot';
export interface PathPoint {
  x: number;
  y: number;
}
export interface Actor {
  kind: ActorKind;
  x: number;
  y: number;
  path: PathPoint[];
  phase: 'arrive' | 'work' | 'leave';
  t: number;
  done: boolean;
  facing: number;
}

export interface Plane {
  t: number;
  x: number;
  y: number;
  speed: number;
  dropped: number;
  dropT: number;
}

export type PopupKind = 'coin' | 'combo' | 'info' | 'vip';
export interface Popup {
  x: number;
  y: number;
  z: number;
  text: string;
  t: number;
  life: number;
  size: number;
  kind: PopupKind;
}

export type ParticleKind = 'star' | 'coin' | 'dust' | 'spark' | 'confetti';
export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
  kind: ParticleKind;
}

export interface Toast {
  id: number;
  title: string;
  body?: string;
  t: number;
}

export interface Stats {
  playTime: number;
  flung: number;
  maxCombo: number;
  earned: number;
  purchases: number;
  runs: number;
  stageTimes: number[];
  buses: number;
  idols: number;
  deliveries: number;
  repairs: number;
  parachutes: number;
}

export interface GameState {
  version: number;
  started: boolean;
  mode: RunMode;
  tutorialStep: 'turn' | 'admit' | 'upgrade' | 'done' | null;
  ended: boolean;
  endingSeen: boolean;
  money: number;
  humanityIn: number;
  runAdmitted: number;
  rankedAdmissions: number;
  rankedScoreVersion: number;
  rankingExcluded: 'admin' | 'legacy' | null;
  spin: number;
  upgrades: Record<UpgradeId, number>;
  portalRanks: number[];
  blade: BladeId;
  perks: Record<string, number>;
  contract: string | null;
  stats: Stats;
}

export interface Settings {
  theme: 'light' | 'dark';
  brightness: number;
  muted: boolean;
  crowdCap: number;
  panelOpen: boolean;
  overview?: boolean;
  adminUnlocked?: boolean;
}
