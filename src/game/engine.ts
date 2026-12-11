import { AudioEngine } from './audio';
import {
  ADMIN_KEY,
  LEVEL_ENERGY,
  STAGE_CROWD,
  STAGE_MULT,
  BLADES,
  BLADE_ORDER,
  CAP_VISIBLE,
  CONTRACTS,
  CROWD_OPTIONS,
  DOOR_BASE_R,
  ENTRANCE_OPEN,
  EXIT_HALF,
  FLING_SPEED,
  HUMANITY,
  PERKS,
  REOPEN_MIN,
  SAVE_KEY,
  STAGES,
  UPGRADES,
  clamp,
  fmt,
  motorSpeed,
  norm,
  rand,
  type BladeDef,
  type ContractDef,
  type PerkDef,
  type UpgradeId,
} from './constants';
import { EventDirector } from './events';
import { getRunMode, type RunMode } from './runModes';
import { IX, IY } from './cam';
import {
  MAX_PORTALS, PORTAL_BUILD_COSTS, PORTAL_BUILD_LEVELS, PORTAL_NAMES, PORTAL_TIERS,
  approachHalfWidth, makePortalLayout, portalRank, type PortalLayout,
} from './portals';
import type {
  Actor,
  GameState,
  Particle,
  ParticleKind,
  PathPoint,
  Person,
  PersonKind,
  Plane,
  Popup,
  PopupKind,
  Settings,
  Toast,
  Vehicle,
} from './types';
import type { BladeId } from './constants';

export interface Slot {
  x: number;
  y: number;
}

export interface Viewport {
  w: number;
  h: number;
  dpr: number;
  inset: number;
  bottomInset?: number;
}

const TAU = Math.PI * 2;
const AZERTY: Record<string, string> = { '&': '1', 'é': '2', '"': '3', "'": '4', '(': '5', '-': '6', 'è': '7', '§': '6' };

const defaultAdmin = () => ({ moneyAdd: 10_000_000, entriesAdd: 1_000_000, crowd: 3000, rateMul: 1, feeMul: 1, speed: 1, free: false, showDebug: false, paused: false });

export function defaultState(): GameState {
  return {
    version: 1,
    started: false,
    mode: 'classic',
    tutorialStep: null,
    ended: false,
    endingSeen: false,
    money: 0,
    humanityIn: 0,
    runAdmitted: 0,
    rankedAdmissions: 0,
    rankedScoreVersion: 2,
    rankingExcluded: null,
    spin: 0,
    upgrades: { promotion: 0, fees: 0, gears: 0, auto: 0, doorSize: 0, portals: 0, exit: 0, blades: 0, groups: 0, maintenance: 0 },
    portalRanks: Array.from({ length: MAX_PORTALS }, () => 0),
    blade: 'straight',
    perks: {},
    contract: null,
    stats: {
      playTime: 0,
      flung: 0,
      maxCombo: 0,
      earned: 0,
      purchases: 0,
      runs: 0,
      stageTimes: [0],
      buses: 0,
      idols: 0,
      deliveries: 0,
      repairs: 0,
      parachutes: 0,
    },
  };
}

export function defaultSettings(): Settings {
  return { theme: 'light', brightness: 1, muted: false, crowdCap: 1200, panelOpen: true };
}

interface Saved {
  state?: Partial<GameState>;
  settings?: Partial<Settings>;
}

export class Game {
  state: GameState;
  settings: Settings;
  audio = new AudioEngine();
  events: EventDirector;

  people: Person[] = [];
  queue: Person[] = [];
  comps: Person[][] = [[], [], [], []];
  vehicles: Vehicle[] = [];
  actors: Actor[] = [];
  plane: Plane | null = null;
  popups: Popup[] = [];
  particles: Particle[] = [];
  toasts: Toast[] = [];

  doorTheta = 0;
  omegaHand = 0;
  omega = 0;
  handAccum = 0;
  keySpin = 0;
  pointer = { active: false, x: 0, y: 0, angle: 0 };
  trail: { x: number; y: number; t: number }[] = [];
  spinEverUsed = false;
  doorScreen = { x: 0, y: 0 };
  S = 28;
  viewport: Viewport = { w: 1280, h: 720, dpr: 1, inset: 0 };

  paused = false;
  uiDialog: 'reopen' | 'ending' | 'levels' | 'ranking' | null = null;
  stageIdx = 0;
  time = 0;
  combo = 0;
  comboT = 0;
  shakeX = 0;
  shakeY = 0;
  incomeShown = 0;
  reducedMotion = false;

  private handSpeed = 0;
  private spawnBudget = 0;
  private boardCooldowns: number[] = [];
  private incomeWindow = 0;
  private incomeTimer = 0;
  comboWindow = 2;
  jam: { portal: number; effort: number; need: number; remaining: number } | null = null;
  nextJam = 0;
  rush = 0;
  rushPortal = 0;
  rushTimer = 0;
  jamFlash = 0;
  flash = 0;
  cameraPulse = 0;
  levelFx = 0;
  admin = defaultAdmin();
  private lastFlingT = -100;
  private shake = 0;
  private boost = { t: 0, speed: 1, fling: 1 };
  private nextId = 1;
  private saveTimer = 0;
  private notifyTimer = 0;
  private listeners = new Set<() => void>();
  private slotSets: Slot[][] = [];
  private slotsKey = '';
  private gateCache: { key: string; layout: PortalLayout[] } | null = null;
  private spinOrigin = { x: 0, y: 0 };

  constructor(saved?: Saved) {
    const s = defaultState();
    const st = defaultSettings();
    if (saved?.state) {
      const src = saved.state;
      Object.assign(s, src);
      const tracked = typeof src.rankedAdmissions === 'number' && Number.isFinite(src.rankedAdmissions);
      const currentScoreVersion = src.rankedScoreVersion === 2;
      s.rankedAdmissions = tracked ? Math.max(0, src.rankedAdmissions!) : 0;
      s.rankedScoreVersion = currentScoreVersion ? 2 : 1;
      s.rankingExcluded = src.rankingExcluded === 'admin'
        ? 'admin'
        : src.rankingExcluded === 'legacy' || (src.started && (!tracked || !currentScoreVersion)) ? 'legacy' : null;
      s.mode = getRunMode(src.mode).id;
      s.tutorialStep = src.tutorialStep && ['turn', 'admit', 'upgrade', 'done'].includes(src.tutorialStep) ? src.tutorialStep : null;
      s.upgrades = { ...defaultState().upgrades, ...(src.upgrades ?? {}), doorSize: clamp(src.upgrades?.doorSize ?? 0, 0, 8) };
      const ranks = Array.isArray(src.portalRanks) ? src.portalRanks : [];
      s.portalRanks = PORTAL_NAMES.map((_, index) => portalRank(ranks[index]));
      s.stats = { ...defaultState().stats, ...(src.stats ?? {}) };
      s.perks = Object.fromEntries(PERKS.map((perk) => [
        perk.id,
        clamp(Math.floor(Number(src.perks?.[perk.id]) || 0), 0, perk.max),
      ]));
      if (!BLADES[s.blade]) s.blade = 'straight';
    }
    if (saved?.settings) Object.assign(st, saved.settings);
    if (st.adminUnlocked) s.rankingExcluded = 'admin';
    if (!CROWD_OPTIONS.includes(st.crowdCap)) st.crowdCap = 1200;
    st.brightness = clamp(Number(st.brightness) || 1, 0.55, 1);
    this.state = s;
    this.settings = st;
    this.stageIdx = this.computeStage();
    this.events = new EventDirector(this);
    this.audio.setMuted(st.muted);
    this.reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.rebuildComps();
    this.ensureSlots();
    if (s.ended && !s.endingSeen) this.uiDialog = 'ending';
  }

  static create(): Game {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const saved = raw ? (JSON.parse(raw) as Saved) : {};
      // One-time cleanup: permanent perks previously granted during admin testing
      // are removed from every existing browser save after this version is deployed.
      const perkResetKey = 'tourne-foule-perks-reset-v1';
      if (localStorage.getItem(perkResetKey) !== '1') {
        if (saved.state) saved.state.perks = {};
        localStorage.setItem(perkResetKey, '1');
      }
      // Admin access is granted by the signed-in account, never by a stale local flag.
      saved.settings = { ...(saved.settings ?? {}), adminUnlocked: false };
      localStorage.removeItem(ADMIN_KEY);
      return new Game(saved);
    } catch {
      /* ignore corrupted save */
    }
    return new Game();
  }
  get adminUnlocked() {
    return !!this.settings.adminUnlocked;
  }
  setAdminUnlocked(v: boolean) {
    this.settings = { ...this.settings, adminUnlocked: v };
    if (v && this.state.started) this.excludeAdminRun();
    if (!v && !this.state.started && this.state.rankingExcluded === 'admin') {
      this.state.rankingExcluded = null;
    }
    try {
      if (v) localStorage.setItem(ADMIN_KEY, '1');
      else localStorage.removeItem(ADMIN_KEY);
    } catch {
      /* ignore */
    }
    this.save();
    this.notify();
  }

  get rankedScore() {
    // A visible crowd figure can represent a fractional number of people when
    // visitor flow exceeds the rendering cap. The leaderboard stores people,
    // so submit the whole admitted-person count instead of rejecting the run.
    return Number.isFinite(this.state.rankedAdmissions)
      ? Math.max(0, Math.floor(this.state.rankedAdmissions))
      : 0;
  }

  private excludeAdminRun() {
    if (this.state.rankingExcluded === 'admin') return;
    this.state.rankingExcluded = 'admin';
    this.save();
  }

  // ---------- subscriptions ----------
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  notify() {
    this.listeners.forEach((l) => l());
  }

  // ---------- derived values ----------
  get u() {
    return this.state.upgrades;
  }
  get mode() {
    return getRunMode(this.state.mode);
  }
  stageThreshold(index: number) {
    return Math.round((STAGES[index]?.min ?? (STAGES[STAGES.length - 1].min + (index - STAGES.length + 1) * 1_500_000_000)) * this.mode.milestones);
  }
  requiredShopLevel(baseLevel: number) {
    return baseLevel === 1 ? 1 : clamp(baseLevel + this.mode.portalLevels, 1, STAGES.length);
  }
  perk(id: string) {
    return this.state.perks[id] ?? 0;
  }
  get contractDef(): ContractDef | null {
    return CONTRACTS.find((c) => c.id === this.state.contract) ?? null;
  }
  get bladeDef(): BladeDef {
    return BLADES[this.state.blade] ?? BLADES.straight;
  }
  get N() {
    return this.bladeDef.count;
  }
  get R() {
    return DOOR_BASE_R * (1 + 0.12 * this.u.doorSize);
  }
  get doorH() {
    return 2.6 + 0.1 * this.u.doorSize;
  }
  get capacity() {
    return 2 + this.u.doorSize + this.bladeDef.capacity;
  }
  /** Number of revolving-door units along the storefront. */
  get portals() {
    return 1 + clamp(Math.floor(this.u.portals) || 0, 0, MAX_PORTALS - 1);
  }
  get totalCapacity() {
    return this.N * this.portalLayout.reduce((sum, gate) => sum + gate.capacity, 0);
  }
  get totalLanes() {
    return this.portalLayout.reduce((sum, gate) => sum + gate.lanes, 0);
  }
  get portalLayout() {
    const key = `${this.portals}|${this.R}|${this.doorH}|${this.capacity}|${this.state.portalRanks.join(',')}`;
    if (this.gateCache?.key !== key) {
      this.gateCache = { key, layout: makePortalLayout(this.portals, this.state.portalRanks, this.R, this.doorH, this.capacity) };
    }
    return this.gateCache.layout;
  }
  portalY(i: number) {
    return this.portalLayout[clamp(i, 0, this.portals - 1)].y;
  }
  get maxPortalRadius() {
    return Math.max(...this.portalLayout.map((gate) => gate.radius));
  }
  get maxPortalHeight() {
    return Math.max(...this.portalLayout.map((gate) => gate.height));
  }
  get portalWorks() {
    return this.portalLayout.reduce((sum, gate) => sum + gate.level - 1, 0);
  }
  get doorwayY0() {
    const first = this.portalLayout[0];
    return first.y - first.radius - 0.2;
  }
  get doorwayY1() {
    const last = this.portalLayout[this.portals - 1];
    return last.y + last.radius + 0.2;
  }
  get exitHalf() {
    return EXIT_HALF * (1 + 0.14 * this.u.exit);
  }
  get stage() {
    return STAGES[this.stageIdx] ?? STAGES[0];
  }
  get W() {
    const footprint = Math.max(...this.portalLayout.map((gate) => Math.abs(gate.y) + gate.extent));
    return Math.max(this.stage.W, footprint + 2.6) + this.portalWorks * 0.19 + this.u.doorSize * 0.24;
  }
  get buildingDepth() {
    return Math.max(this.stage.D + this.portalWorks * 0.5 + this.u.doorSize * 0.34, 2 * this.maxPortalRadius + 1.5);
  }
  get buildingH() {
    return Math.max(this.stage.H + this.portalWorks * 0.37, this.maxPortalHeight + 0.72 * this.maxPortalRadius + 3.15) + this.u.doorSize * 0.24;
  }
  get active() {
    return this.state.started && !this.paused && !this.admin.paused && this.uiDialog === null;
  }
  get stageMul() {
    return Math.min(250, STAGE_MULT ** this.stageIdx * (1 + 0.01 * this.perk('prestige')));
  }
  get level() {
    return this.stageIdx + 1;
  }
  get maxLevel() {
    return STAGES.length;
  }
  /** Foule réellement affichée : le réglage, rehaussé automatiquement par le niveau. */
  get crowdDisplay() {
    const byStage = STAGE_CROWD[Math.min(this.stageIdx, STAGE_CROWD.length - 1)] ?? 500;
    return clamp(Math.max(this.admin.crowd, this.settings.crowdCap, byStage), 100, 12000);
  }
  get nextStage() {
    const index = this.stageIdx + 1;
    const stage = STAGES[index];
    return stage ? { ...stage, min: this.stageThreshold(index) } : null;
  }
  /** Progression 0..1 vers le niveau suivant. */
  get levelProgress() {
    const cur = this.stageThreshold(this.stageIdx);
    const next = this.nextStage;
    if (!next) return 1;
    return clamp((this.state.humanityIn - cur) / (next.min - cur), 0, 1);
  }
  get levelEntriesLeft() {
    const next = this.nextStage;
    return next ? Math.max(0, next.min - this.state.humanityIn) : 0;
  }
  get handEff() {
    return (1 + 0.12 * this.u.gears) * (1 + 0.07 * this.perk('hand')) * this.bladeDef.handMul;
  }
  get coastTau() {
    return 2.2 * (1 + 0.15 * this.u.gears) * (1 + 0.08 * this.perk('coast'));
  }
  get handCap() {
    return 16 * (1 + 0.06 * this.u.gears) * (1 + 0.04 * this.perk('hand')) * (this.contractDef?.handCapMul ?? 1);
  }
  get flingSpeed() {
    return FLING_SPEED * this.bladeDef.flingMul * (this.contractDef?.flingMul ?? 1) * this.boost.fling;
  }
  get flingOmega() {
    return this.flingSpeed / this.maxPortalRadius;
  }
  get omegaAuto() {
    if (this.u.auto <= 0 || this.jam) return 0;
    const a = motorSpeed(this.u.auto) * (1 + 0.06 * this.perk('motor')) * this.boost.speed;
    return Math.min(a, 0.85 * this.flingOmega);
  }
  get arrivalRate() {
    return 0.8 * 1.3 ** this.u.promotion * 1.06 ** this.perk('marketing') * (this.contractDef?.rateMul ?? 1) * this.stageMul * this.admin.rateMul * this.mode.visitors;
  }
  get fee() {
    return 1.3 ** this.u.fees * 1.06 ** this.perk('ticket') * (this.contractDef?.feeMul ?? 1) * this.bladeDef.feeMul * this.stageMul * this.admin.feeMul * this.mode.income;
  }
  get personValue() {
    return this.arrivalRate / Math.min(this.arrivalRate, CAP_VISIBLE);
  }
  get groupChance() {
    return Math.min(0.8, (this.u.groups > 0 ? 0.15 * this.u.groups * (this.contractDef?.groupMul ?? 1) : 0) + 0.015 * this.perk('groups'));
  }
  get groupMax() {
    return 1 + this.u.groups;
  }
  get unlockedBlades(): BladeId[] {
    return BLADE_ORDER.slice(0, 1 + clamp(this.u.blades, 0, BLADE_ORDER.length - 1));
  }
  get nextBlade(): BladeDef | null {
    const next = BLADE_ORDER[1 + this.u.blades];
    return next ? BLADES[next] : null;
  }
  get canReopen() {
    return this.state.runAdmitted >= this.reopenMinimum;
  }
  get reopenMinimum() {
    return Math.ceil(REOPEN_MIN * this.mode.reopen);
  }
  get reopenEnergy() {
    return this.canReopen ? Math.floor((3.1 * Math.sqrt(this.state.runAdmitted / 200) + Math.log10(this.state.runAdmitted / this.reopenMinimum + 1)) * this.mode.energy) + this.perk('reserve') : 0;
  }
  get boostActive() {
    return this.boost.t > 0;
  }

  upgradeCost(id: UpgradeId): number {
    const def = UPGRADES.find((d) => d.id === id);
    if (!def) return Infinity;
    const lvl = this.u[id];
    if (id === 'portals') return this.portalBuildCost(this.portals);
    if (id === 'blades') {
      const next = BLADE_ORDER[1 + lvl];
      return next ? Math.ceil(BLADES[next].cost * this.mode.price) : Infinity;
    }
    if (lvl >= def.max) return Infinity;
    if (id === 'doorSize') return Math.ceil(def.base * (1 + lvl * 0.35) ** 2 * 1.12 ** lvl * this.mode.price);
    return Math.ceil(def.base * def.growth ** lvl * this.mode.price);
  }
  canBuyUpgrade(id: UpgradeId) {
    const cost = this.upgradeCost(id);
    if (!Number.isFinite(cost)) return false;
    if (this.admin.free) return true;
    return this.state.money >= cost && (id !== 'portals' || this.level >= this.requiredShopLevel(PORTAL_BUILD_LEVELS[this.portals]));
  }
  portalBuildCost(index: number) {
    return Math.ceil((PORTAL_BUILD_COSTS[index] ?? Infinity) * this.mode.price);
  }
  portalUpgradeCost(index: number) {
    const gate = this.portalLayout[index];
    const next = gate && PORTAL_TIERS[gate.level];
    return next ? Math.ceil(next.cost * (1 + index * 0.22) * this.mode.price) : Infinity;
  }
  canUpgradePortal(index: number) {
    const gate = this.portalLayout[index];
    const next = gate && PORTAL_TIERS[gate.level];
    return !!next && (this.admin.free || (this.level >= this.requiredShopLevel(next.stage) && this.state.money >= this.portalUpgradeCost(index)));
  }
  buyPortalUpgrade(index: number) {
    if (!this.state.started || !this.canUpgradePortal(index)) return false;
    const gate = this.portalLayout[index];
    this.state.money -= this.admin.free ? 0 : this.portalUpgradeCost(index);
    this.setPortalRank(index, gate.level);
    const upgraded = this.portalLayout[index];
    this.recordPurchase();
    this.audio.cash();
    this.popup(0, upgraded.y, upgraded.height + 1, `${upgraded.name} · Niv. ${upgraded.level}`, 'info');
    this.burst(upgraded.start + 0.5, upgraded.y, 0.3, 'confetti', 14);
    this.cameraPulse = this.reducedMotion ? 0 : 0.6;
    this.save();
    this.notify();
    return true;
  }
  perkCost(def: PerkDef): number {
    return Math.ceil(def.base * def.growth ** this.perk(def.id) * this.mode.price);
  }
  upgradeDef(id: UpgradeId) {
    return UPGRADES.find((d) => d.id === id);
  }

  private computeStage() {
    let idx = 0;
    for (let i = 1; i < STAGES.length; i++) {
      if (this.state.humanityIn < this.stageThreshold(i)) break;
      idx = i;
    }
    return idx;
  }

  // ---------- lifecycle ----------
  chooseMode(mode: RunMode) {
    if (this.state.started) return;
    this.state.mode = mode;
    this.stageIdx = this.computeStage();
    this.save();
    this.notify();
  }
  start() {
    if (this.state.started) return;
    if (this.adminUnlocked) this.excludeAdminRun();
    this.state.rankedAdmissions = 0;
    this.state.rankedScoreVersion = 2;
    if (this.state.rankingExcluded === 'legacy') this.state.rankingExcluded = null;
    this.state.started = true;
    this.state.tutorialStep = 'turn';
    this.paused = false;
    this.uiDialog = null;
    this.audio.unlock();
    this.save();
    this.notify();
  }
  replayTutorial() {
    if (!this.state.started) return;
    this.paused = false;
    this.uiDialog = null;
    this.setTutorialStep('turn');
  }
  finishTutorial() {
    this.setTutorialStep(null);
  }
  private setTutorialStep(step: GameState['tutorialStep']) {
    this.state.tutorialStep = step;
    this.save();
    this.notify();
  }
  private recordPurchase() {
    this.state.stats.purchases++;
    if (this.state.tutorialStep === 'upgrade') this.setTutorialStep('done');
  }
  setPaused(v: boolean) {
    if (!this.state.started) return;
    this.paused = v;
    this.notify();
  }
  setDialog(d: Game['uiDialog']) {
    const closingRanking = d === null && this.uiDialog === 'ranking';
    this.uiDialog = d;
    if (d === 'ranking') {
      this.keySpin = 0;
      this.pointerUp();
    }
    if (d === null && !closingRanking) {
      this.paused = false;
      if (this.state.ended) this.state.endingSeen = true;
    }
    this.notify();
  }
  dismissEnding() {
    this.state.endingSeen = true;
    this.uiDialog = null;
    this.save();
    this.notify();
  }
  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    if (patch.adminUnlocked) this.excludeAdminRun();
    if (patch.crowdCap !== undefined && this.admin.crowd < patch.crowdCap) this.admin.crowd = patch.crowdCap;
    if (patch.muted !== undefined) this.audio.setMuted(patch.muted);
    if (patch.crowdCap !== undefined) this.ensureSlots(true);
    this.notify();
  }
  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ state: this.state, settings: this.settings }));
    } catch {
      /* storage unavailable */
    }
  }
  returnToMenu(recordRun = true) {
    // Capture the active run before clearing its state, so its score and duration stay paired.
    if (recordRun && this.state.started && !this.state.ended && !this.state.rankingExcluded) {
      this.state.ended = true;
      this.notify();
    }
    const perks = { ...this.state.perks };
    this.state = { ...defaultState(), perks };
    this.settings = { ...this.settings, adminUnlocked: false };
    this.stageIdx = 0;
    this.paused = false;
    this.uiDialog = null;
    this.resetRuntime();
    this.toasts = [];
    this.spinEverUsed = false;
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(ADMIN_KEY);
    } catch { /* ignore */ }
    this.save();
    this.notify();
  }
  hardReset() {
    this.notify();
    this.state = defaultState();
    this.admin = defaultAdmin();
    this.stageIdx = 0;
    this.paused = false;
    this.uiDialog = null;
    this.resetRuntime();
    this.toasts = [];
    this.spinEverUsed = false;
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(ADMIN_KEY);
    } catch {
      /* ignore */
    }
    this.settings = { ...this.settings, adminUnlocked: false };
    this.notify();
  }
  private resetRuntime() {
    this.people = [];
    this.queue = [];
    this.vehicles = [];
    this.actors = [];
    this.plane = null;
    this.popups = [];
    this.particles = [];
    this.spawnBudget = 0;
    this.boardCooldowns = [];
    this.slotSets = [];
    this.slotsKey = '';
    this.doorTheta = 0;
    this.omegaHand = 0;
    this.omega = 0;
    this.keySpin = 0;
    this.pointerUp();
    this.handSpeed = 0;
    this.handAccum = 0;
    this.combo = 0;
    this.comboT = 0;
    this.boost = { t: 0, speed: 1, fling: 1 };
    this.jam = null;
    this.jamFlash = 0;
    this.nextJam = rand(40, 75);
    this.rush = 0;
    this.incomeWindow = 0;
    this.incomeShown = 0;
    this.flash = 0;
    this.cameraPulse = 0;
    this.levelFx = 0;
    this.rebuildComps();
    this.events.reset();
    this.ensureSlots(true);
  }

  // ---------- purchases ----------
  buy(id: UpgradeId): boolean {
    const def = this.upgradeDef(id);
    if (!def || !this.canBuyUpgrade(id)) return false;
    const lvl = this.u[id];
    const cost = this.admin.free ? 0 : this.upgradeCost(id);
    const previous = this.portalLayout;
    this.state.money -= cost;
    if (id === 'blades') {
      const next = BLADE_ORDER[1 + lvl];
      this.u.blades = lvl + 1;
      if (next) this.selectBlade(next, true);
    } else {
      this.u[id] = lvl + 1;
      if (id === 'doorSize') {
        this.syncPortals(previous);
        this.popup(0, 0, this.maxPortalHeight + 1.3, 'Magasin agrandi !', 'info');
        this.shake = Math.max(this.shake, 3);
      } else if (id === 'auto' && lvl === 0) {
        this.popup(0, 0, this.doorH + 1.3, 'Entraînement automatique', 'info');
      } else if (id === 'groups' && lvl === 0) {
        this.popup(0, 0, this.doorH + 1.3, 'Admission en groupe', 'info');
      } else if (id === 'portals') {
        this.syncPortals(previous);
        const gate = this.portalLayout[this.portals - 1];
        this.toast(`${gate.name} est ouvert`, `${this.portals} portiques et ${this.totalLanes} voies d'accès.`);
        this.popup(0, gate.y, gate.height + 1.3, `PORTIQUE ${gate.name.toUpperCase()}`, 'vip');
        this.shake = Math.max(this.shake, 4);
        this.audio.fanfare();
      } else if (id === 'exit') {
        this.popup(0, 0, this.doorH + 1.3, 'Sortie élargie', 'info');
      }
    }
    this.recordPurchase();
    this.audio.cash();
    if (id === 'portals' || id === 'doorSize') this.save();
    this.notify();
    return true;
  }

  selectBlade(id: BladeId, silent = false) {
    if (id === this.state.blade || !this.unlockedBlades.includes(id)) return;
    this.dumpRiders();
    this.state.blade = id;
    this.rebuildComps();
    if (!silent) this.audio.click();
    this.popup(0, 0, this.doorH + 1.3, this.bladeDef.name, 'info');
    this.notify();
  }

  private dumpRiders() {
    const span = TAU / this.N;
    this.comps.forEach((arr, comp) => {
      const portal = Math.floor(comp / this.N);
      const yP = this.portalY(portal);
      for (const p of arr) {
        const a = this.doorTheta + (comp % this.N) * span + p.rel;
        p.x = Math.max(0.6, Math.cos(a) * p.rad);
        p.y = yP + Math.sin(a) * p.rad;
        p.state = 'flung';
        p.t = 0;
        p.z = 0.2;
        p.vx = rand(1.5, 3);
        p.vy = rand(-1.5, 1.5);
        p.vz = rand(2.5, 4);
        p.spinDir = Math.random() < 0.5 ? -1 : 1;
        p.rot = 0;
      }
    });
  }
  private rebuildComps() {
    this.comps = Array.from({ length: this.portals * this.N }, () => []);
    this.boardCooldowns = Array.from({ length: this.portals }, () => 0);
  }
  private syncPortals(previous: readonly PortalLayout[]) {
    const gates = this.portalLayout;
    if (previous.length !== gates.length) {
      for (const p of this.comps.flat()) {
        p.state = 'queue';
        p.moving = false;
        this.queue.push(p);
      }
      this.queue.forEach((p, i) => { p.portal = i % gates.length; });
      for (const p of this.people) p.portal = clamp(p.portal, 0, gates.length - 1);
      if (this.jam) this.jam.portal = Math.min(this.jam.portal, gates.length - 1);
      this.rebuildComps();
    } else {
      for (const p of this.comps.flat()) {
        const gate = gates[p.portal];
        const old = previous[p.portal];
        p.rad *= gate.radius / old.radius;
        p.y += gate.y - old.y;
      }
    }
    this.ensureSlots(true);
  }
  private setPortalRank(index: number, rank: number) {
    const previous = this.portalLayout;
    if (!previous[index]) return;
    this.state.portalRanks[index] = portalRank(rank);
    this.syncPortals(previous);
  }
  private choosePortal() {
    const gates = this.portalLayout;
    if (gates.length === 1) return 0;
    const counts = gates.map(() => 0);
    for (const p of this.queue) if (p.state === 'queue') counts[clamp(p.portal, 0, gates.length - 1)]++;
    let best = 0;
    for (let i = 1; i < gates.length; i++) {
      if (counts[i] / gates[i].lanes < counts[best] / gates[best].lanes) best = i;
    }
    return best;
  }

  buyPerk(id: string): boolean {
    // Admin runs can never grant permanent progression, even with free purchases.
    if (this.adminUnlocked || this.state.rankingExcluded === 'admin') return false;
    const def = PERKS.find((p) => p.id === id);
    if (!def) return false;
    const lvl = this.perk(id);
    if (lvl >= def.max) return false;
    const cost = this.admin.free ? 0 : this.perkCost(def);
    if (this.state.spin < cost) return false;
    this.state.spin -= cost;
    this.state.perks[id] = lvl + 1;
    this.audio.cash();
    this.notify();
    return true;
  }

  reopen(contractId: string | null) {
    const energy = this.reopenEnergy;
    if (energy <= 0) return;
    const s = this.state;
    s.spin += energy;
    s.stats.runs++;
    s.contract = contractId;
    s.money = 0;
    s.runAdmitted = 0;
    s.rankedAdmissions = 0;
    s.rankedScoreVersion = 2;
    if (s.rankingExcluded === 'legacy') s.rankingExcluded = null;
    s.upgrades = { ...defaultState().upgrades, doorSize: clamp(this.perk('mason'), 0, 8), portals: clamp(this.perk('architect'), 0, 2) };
    s.portalRanks = PORTAL_NAMES.map(() => 0);
    s.blade = 'straight';
    this.resetRuntime();
    this.uiDialog = null;
    this.paused = false;
    this.toast('Entreprise réouverte', `+${energy} énergie de rotation`);
    this.audio.fanfare();
    this.save();
    this.notify();
  }

  // ---------- pannes et arrivées massives ----------
  updateJams(dt: number) {
    if (!this.state.started || this.state.ended) return;
    const maintenance = this.u.maintenance;
    if (maintenance >= 7) {
      if (this.jam) {
        this.jam = null;
        this.jamFlash = 0;
        this.toast('Maintenance parfaite', 'Les portiques sont désormais sans panne.');
        this.notify();
      }
      return;
    }
    if (this.state.humanityIn < 500) {
      this.jam = null;
      this.jamFlash = 0;
      return;
    }
    if (this.jam) {
      this.jam.remaining -= dt;
      this.jamFlash = Math.max(0, this.jamFlash - dt);
      // Intelligent maintenance shortens the automatic repair countdown at every level.
      if (this.jam.remaining <= 0) this.finishJam(true);
      return;
    }
    this.nextJam -= dt;
    if (this.nextJam <= 0) {
      const level = this.stageIdx;
      const repairSeconds = [26, 22, 18, 14, 10, 6, 3][maintenance] ?? 3;
      this.jam = {
        portal: Math.floor(Math.random() * this.portals),
        effort: 0,
        need: Math.max(1, 3 + Math.min(3, level) - (maintenance >= 2 ? 1 : 0)),
        remaining: repairSeconds,
      };
      this.jamFlash = 1;
      this.omegaHand = 0;
      this.audio.thud();
      this.toast('Panne ! La porte est bloquée', 'Cliquez sur la porte (ou sur Réparer) pour la remettre en marche.');
      this.burst(0, this.portalY(this.jam.portal), this.doorH + 1, 'spark', 10);
      // Higher maintenance levels make failures increasingly rare.
      const intervalBonus = [1, 1.33, 1.8, 2.5, 4, 10, 0][maintenance] ?? 10;
      this.nextJam = rand(45, 80) * intervalBonus * (1 + 0.08 * this.perk('repair'));
      this.notify();
    }
  }

  repairJam() {
    if (!this.jam) return;
    this.jam.effort += 1;
    this.audio.click();
    this.burst(0, this.portalY(this.jam.portal), this.doorH + 1, 'spark', 4);
    if (this.jam.effort >= this.jam.need) this.finishJam(false);
    this.notify();
  }

  private finishJam(auto: boolean) {
    const portal = this.jam?.portal ?? 0;
    this.jam = null;
    this.jamFlash = 1;
    this.boostDoor(18, 1.7, 1.3);
    this.state.stats.repairs++;
    const bonus = Math.floor(35 + this.level * 12 + Math.random() * 20);
    this.rush += bonus;
    this.rushPortal = portal;
    this.popup(0, this.portalY(portal), this.doorH + 1.4, auto ? 'Réparation automatique' : 'PORTE RÉPARÉE !', 'vip');
    const boostText = this.u.auto > 0 ? 'le moteur tourne plus vite' : 'vos gestes sont amplifiés';
    this.toast(auto ? 'Réparation d’urgence' : 'Porte réparée !', `Une foule arrive (+${bonus} visiteurs) et ${boostText} pendant 18 s.`);
    this.audio.fanfare();
    this.notify();
  }

  private updateRush(dt: number) {
    if (this.rush <= 0) return;
    this.rushTimer = (this.rushTimer ?? 0) - dt;
    if (this.rushTimer > 0) return;
    this.rushTimer = 0.09;
    const batch = Math.min(6, this.rush);
    for (let i = 0; i < batch; i++) {
      const portal = (this.rushPortal + (i % this.portals)) % this.portals;
      const gate = this.portalLayout[portal];
      const p = this.makePerson(Math.random() < 0.15 ? 'child' : 'normal', gate.start + rand(3.2, 6), gate.y + rand(-gate.halfWidth, gate.halfWidth));
      p.portal = portal;
      p.alpha = 0;
      this.pushPerson(p);
    }
    this.rush -= batch;
    if (this.rush < 0) this.rush = 0;
  }

  // ---------- admin ----------

  adminMoney(delta: number) {
    this.excludeAdminRun();
    this.state.money = Math.max(0, this.state.money + delta);
    this.notify();
  }
  adminSetMoney(v: number) {
    this.excludeAdminRun();
    this.state.money = Math.max(0, v);
    this.notify();
  }
  adminEntries(delta: number) {
    this.excludeAdminRun();
    this.state.humanityIn = Math.max(0, this.state.humanityIn + delta);
    this.state.runAdmitted = Math.max(0, this.state.runAdmitted + delta);
    this.stageIdx = this.computeStage();
    this.ensureSlots(true);
    this.notify();
  }
  adminSetStage(idx: number) {
    this.excludeAdminRun();
    const i = clamp(Math.floor(idx), 0, STAGES.length - 1);
    this.state.humanityIn = clamp(this.state.humanityIn, this.stageThreshold(i), i + 1 < STAGES.length ? this.stageThreshold(i + 1) - 1 : HUMANITY);
    this.stageIdx = i;
    this.ensureSlots(true);
    this.notify();
  }
  adminLevel(delta: number) {
    this.adminSetStage(this.stageIdx + delta);
  }
  adminCrowd(delta: number) {
    this.excludeAdminRun();
    this.admin.crowd = clamp(this.admin.crowd + delta, 100, 12000);
    this.ensureSlots(true);
    this.notify();
  }
  adminUpgrade(id: UpgradeId, delta: number) {
    const def = UPGRADES.find((d) => d.id === id);
    if (!def) return;
    this.excludeAdminRun();
    const previous = this.portalLayout;
    this.u[id] = clamp(this.u[id] + delta, 0, def.max);
    if (id === 'doorSize' || id === 'portals') this.syncPortals(previous);
    this.notify();
  }
  adminMaxAll() {
    this.excludeAdminRun();
    const previous = this.portalLayout;
    for (const d of UPGRADES) this.u[d.id] = d.max;
    this.state.portalRanks = PORTAL_NAMES.map(() => PORTAL_TIERS.length - 1);
    this.syncPortals(previous);
    this.selectBlade('turbine', true);
    // Permanent perks are intentionally excluded from admin maxing.
    this.save();
    this.toast('Améliorations maximisées', 'Portiques, voies et améliorations classiques.');
  }
  adminSetBlade(id: string) {
    if (!(id in BLADES)) return;
    this.excludeAdminRun();
    this.u.blades = 4;
    this.selectBlade(id as BladeId, true);
  }
  adminSetPortals(n: number) {
    this.excludeAdminRun();
    const previous = this.portalLayout;
    this.u.portals = clamp(Math.floor(n) || 0, 0, MAX_PORTALS - 1);
    this.syncPortals(previous);
    this.save();
    this.notify();
  }
  adminPortalRank(index: number, rank: number) {
    this.excludeAdminRun();
    this.setPortalRank(index, rank);
    this.save();
    this.notify();
  }
  adminSetPerk(_id: string, _v: number) {
    // Permanent perks cannot be changed from the admin panel.
    this.excludeAdminRun();
    this.toast('Avantages permanents protégés', 'Ils ne progressent qu’en partie normale.');
    this.notify();
  }
  adminTrigger(kind: string) {
    if (kind !== 'reset') this.excludeAdminRun();
    switch (kind) {
      case 'bus':
      case 'tram':
      case 'idol':
      case 'guide':
      case 'parade':
        (this.events as unknown as { trigger: (k: string) => void }).trigger(kind);
        break;
      case 'courier':
      case 'robot':
        (this.events as unknown as { trigger: (k: string) => void }).trigger(kind);
        break;
      case 'plane':
        (this.events as unknown as { trigger: (k: string) => void }).trigger('plane');
        break;
      case 'fling': {
        const n = Math.min(40, this.comps.reduce((a, c) => a + c.length, 0));
        for (let i = 0; i < n; i++) {
          const comp = this.comps.findIndex((c) => c.length > 0);
          if (comp < 0) break;
          const p = this.comps[comp][0];
          this.comps[comp].shift();
          this.flingPerson(p, rand(2, 6), rand(-3, 3), 1);
        }
        break;
      }
      case 'levelup':
        this.state.humanityIn = this.nextStage ? this.nextStage.min : HUMANITY;
        this.checkStage();
        break;
      case 'ending':
        this.state.humanityIn = HUMANITY;
        this.state.ended = true;
        this.uiDialog = 'ending';
        break;
      case 'reset':
        this.hardReset();
        break;
      default:
        break;
    }
    this.notify();
  }

  // ---------- input ----------
  pointerDown(x: number, y: number) {
    if (this.jam) {
      this.repairJam();
      return;
    }
    if (!this.active) return;
    this.audio.unlock();
    this.pointer.active = true;
    this.pointer.x = x;
    this.pointer.y = y;
    let nearest = Infinity;
    for (const gate of this.portalLayout) {
      const gx = this.doorScreen.x - gate.y * IX * this.S;
      const gy = this.doorScreen.y + (gate.y * IY - gate.height * 0.32) * this.S;
      const distance = Math.hypot(x - gx, y - gy);
      if (distance < nearest) {
        nearest = distance;
        this.spinOrigin = { x: gx, y: gy };
      }
    }
    this.pointer.angle = Math.atan2(y - this.spinOrigin.y, x - this.spinOrigin.x);
    this.trail.length = 0;
    this.trail.push({ x, y, t: this.time });
  }
  pointerMove(x: number, y: number) {
    if (!this.pointer.active) return;
    const dx = x - this.spinOrigin.x;
    const dy = y - this.spinOrigin.y;
    if (Math.hypot(dx, dy) > this.S * 0.7) {
      const a = Math.atan2(dy, dx);
      const delta = norm(a - this.pointer.angle);
      if (Math.abs(delta) < 1.2) {
        this.handAccum += delta;
        if (Math.abs(delta) > 0.01) this.spinEverUsed = true;
      }
      this.pointer.angle = a;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.trail.push({ x, y, t: this.time });
    if (this.trail.length > 48) this.trail.shift();
  }
  pointerUp() {
    this.pointer.active = false;
  }
  keyDown(key: string): boolean {
    const k = key.toLowerCase();
    if (k === 'arrowright' || k === 'd') {
      this.keySpin = 1;
      return true;
    }
    if (k === 'arrowleft' || k === 'q' || k === 'a') {
      this.keySpin = -1;
      return true;
    }
    const def = UPGRADES.find((d) => d.key === (AZERTY[key] ?? key));
    if (def && this.active) {
      this.buy(def.id);
      return true;
    }
    return false;
  }
  keyUp(key: string) {
    const k = key.toLowerCase();
    if (k === 'arrowright' || k === 'd' || k === 'arrowleft' || k === 'q' || k === 'a') this.keySpin = 0;
  }

  screenToWorld(sx: number, sy: number): PathPoint {
    const ux = (sx - this.doorScreen.x) / this.S;
    const uy = (sy - this.doorScreen.y) / this.S;
    const a = ux / 0.8660254;
    return { x: (a + 2 * uy) / 2, y: (2 * uy - a) / 2 };
  }

  // ---------- helpers for events ----------
  makePerson(kind: PersonKind, x: number, y: number): Person {
    return {
      id: this.nextId++,
      kind,
      variant: Math.floor(Math.random() * 4),
      value: this.personValue,
      feeMul: 1,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      state: 'queue',
      tx: 0,
      ty: 0,
      speed: rand(2.1, 2.9),
      phase: Math.random() * TAU,
      moving: false,
      comp: 0,
      rel: 0,
      rad: 0,
      t: 0,
      rot: 0,
      alpha: 1,
      scale: kind === 'child' ? 0.66 : 1,
      groupSize: 1,
      spinDir: 1,
      jx: rand(-0.42, 0.42),
      jy: rand(-0.34, 0.34),
      portal: -1,
      exitStage: 0,
      inside: false,
    };
  }
  pushPerson(p: Person) {
    if (p.portal < 0) p.portal = this.choosePortal();
    p.portal = clamp(p.portal, 0, this.portals - 1);
    this.people.push(p);
    this.queue.push(p);
  }
  spawnAt(x: number, y: number, kind: PersonKind) {
    const p = this.makePerson(kind, x, y);
    p.alpha = 0.4;
    this.pushPerson(p);
  }
  queueEndSlot(): Slot {
    return this.slotFor(this.queue.length);
  }
  steer(o: PathPoint, tx: number, ty: number, speed: number, dt: number): number {
    const dx = tx - o.x;
    const dy = ty - o.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return 0;
    const step = Math.min(d, speed * dt);
    o.x += (dx / d) * step;
    o.y += (dy / d) * step;
    return d - step;
  }
  boostDoor(sec: number, speed: number, fling: number) {
    this.boost = { t: sec, speed, fling };
  }
  addMoney(m: number) {
    this.state.money += m;
    this.state.stats.earned += m;
    this.incomeWindow += m;
  }
  popup(x: number, y: number, z: number, text: string, kind: PopupKind = 'coin') {
    if (this.popups.length > 10) this.popups.splice(0, this.popups.length - 10 + 1);
    this.popups.push({ x, y, z, text, t: 0, life: kind === 'coin' ? 0.9 : 1.6, size: kind === 'combo' ? 17 : kind === 'coin' ? 13 : 15, kind });
  }
  burst(x: number, y: number, z: number, kind: ParticleKind, n: number) {
    if (this.particles.length > 260) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = kind === 'dust' ? rand(0.4, 1.2) : rand(1, 2.8);
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: kind === 'dust' ? rand(0.3, 0.9) : rand(2, 5),
        t: 0,
        life: kind === 'spark' ? rand(0.25, 0.5) : rand(0.5, 0.9),
        kind,
      });
    }
  }
  toast(title: string, body?: string) {
    const t: Toast = { id: this.nextId++, title, body, t: 0 };
    this.toasts.push(t);
    if (this.toasts.length > 3) this.toasts.shift();
    this.notify();
  }

  // ---------- main update ----------
  update(rawDt: number) {
    const dt = Math.min(0.25, rawDt * (this.admin.speed || 1));
    this.time += dt;
    const active = this.active;
    this.ensureSlots();
    if (active) {
      this.state.stats.playTime += dt;
      this.updateDoor(dt, true);
      this.updateSpawning(dt);
      this.updateQueue(dt);
      this.updateRiders(dt);
      this.updatePeople(dt);
      this.events.update(dt);
      this.updateJams(dt);
      this.updateRush(dt);
      this.checkStage();
      this.incomeTimer += dt;
      if (this.incomeTimer >= 0.5) {
        const rate = this.incomeWindow / this.incomeTimer;
        this.incomeShown = this.incomeShown * 0.35 + rate * 0.65;
        this.incomeWindow = 0;
        this.incomeTimer = 0;
      }
      if (this.state.humanityIn >= HUMANITY && !this.state.ended) {
        this.state.ended = true;
        this.uiDialog = 'ending';
        this.audio.fanfare();
        this.save();
      }
    } else {
      this.handAccum = 0;
      this.updateDoor(dt, false);
    }
    this.updateEffects(dt);
    this.notifyTimer += dt;
    if (this.notifyTimer >= 0.1) {
      this.notifyTimer = 0;
      this.notify();
    }
    this.saveTimer += dt;
    if (this.saveTimer >= 6) {
      this.saveTimer = 0;
      this.save();
    }
  }

  private ensureSlots(force = false) {
    const cap = this.crowdDisplay;
    const gates = this.portalLayout;
    const key = `${this.gateCache?.key}|${cap}`;
    if (!force && key === this.slotsKey) return;
    this.slotsKey = key;
    const lanes = this.totalLanes;
    this.slotSets = gates.map((gate) => {
      const count = Math.ceil(cap * gate.lanes / lanes) + 32;
      const slots: Slot[] = [];
      for (let row = 0; slots.length < count; row++) {
        const x = gate.start + 1.05 + row * 0.58;
        const width = x <= gate.end
          ? approachHalfWidth(gate, x) * 0.93
          : Math.min(gate.extent - 0.2, gate.halfWidth + (x - gate.end) * 0.26);
        const columns = x <= gate.end ? gate.lanes : Math.max(gate.lanes, Math.floor(width * 3.4));
        for (let j = 0; j < columns && slots.length < count; j++) {
          const y = gate.y + width * (2 * (j + 0.5) / columns - 1);
          slots.push({ x: x + ((j + row) % 2 ? 0.1 : -0.1), y });
        }
      }
      return slots;
    });
  }
  slotFor(i: number, portal = 0): Slot {
    const set = this.slotSets[clamp(portal, 0, this.slotSets.length - 1)] ?? this.slotSets[0];
    if (!set || set.length === 0) return { x: this.R + 1.5, y: this.portalY(portal) };
    return set[Math.min(Math.max(0, i), set.length - 1)];
  }

  private updateDoor(dt: number, active: boolean) {
    let hand = 0;
    if (active && this.keySpin !== 0) this.handAccum += this.keySpin * 7 * dt;
    if (this.handAccum !== 0) {
      hand = this.handAccum / Math.max(dt, 1 / 240);
      this.handAccum = 0;
    }
    this.handSpeed += (hand - this.handSpeed) * (1 - Math.exp(-dt / 0.05));
    const handBoost = active && this.u.auto === 0 ? this.boost.speed : 1;
    const target = clamp(this.handSpeed * this.handEff * handBoost, -this.handCap, this.handCap);
    const cur = this.omegaHand;
    const tm = Math.abs(target);
    const cm = Math.abs(cur);
    if (tm > 0.4 && (target * cur >= 0 || cm < 0.4)) {
      const tau = tm > cm ? 0.09 : this.coastTau;
      this.omegaHand = cur + (target - cur) * (1 - Math.exp(-dt / tau));
    } else {
      this.omegaHand = cm < 0.02 ? 0 : cur * Math.exp(-dt / this.coastTau);
    }
    if (active && this.boost.t > 0) {
      this.boost.t -= dt;
      if (this.boost.t <= 0) {
        this.boost = { t: 0, speed: 1, fling: 1 };
      }
    }
    this.omega = this.jam && active ? 0 : active ? this.omegaHand + this.omegaAuto : this.omegaHand;
    if (this.jam && active) this.omegaHand = 0;
    if (Math.abs(this.omega) > 0.001) this.doorTheta = norm(this.doorTheta + this.omega * dt);
    if (Math.abs(this.omegaHand) > 0.6) this.spinEverUsed = true;
    if (active && this.state.tutorialStep === 'turn' && Math.abs(hand) > 0.5 && Math.abs(this.omegaHand) > 0.55) {
      this.setTutorialStep('admit');
    }
  }

  private updateSpawning(dt: number) {
    const rate = this.arrivalRate;
    const vis = Math.min(rate, CAP_VISIBLE);
    const value = rate / vis;
    this.spawnBudget += vis * dt;
    let n = 0;
    while (this.spawnBudget >= 1 && this.queue.length < this.crowdDisplay && n < 32) {
      this.spawnBudget -= 1;
      this.spawnWalkIn(value);
      n++;
    }
    if (this.queue.length >= this.crowdDisplay) this.spawnBudget = Math.min(this.spawnBudget, 4);
  }

  private spawnWalkIn(value: number) {
    const portal = this.choosePortal();
    const gate = this.portalLayout[portal];
    const group = this.u.groups > 0 && Math.random() < this.groupChance;
    const kind: PersonKind = group ? 'group' : Math.random() < 0.2 ? 'child' : 'normal';
    const approach = Math.min(7.5, (gate.end - gate.start) * 0.55);
    const p = this.makePerson(kind, gate.start + approach + rand(0.7, 2.4), gate.y + rand(-gate.halfWidth, gate.halfWidth));
    p.portal = portal;
    if (group) {
      p.groupSize = 2 + Math.floor(Math.random() * this.groupMax);
      p.value = value * p.groupSize;
      p.feeMul = 1.5;
    } else {
      p.value = value;
    }
    p.alpha = 0;
    if (this.queue.length >= this.crowdDisplay + this.portals * 8) return;
    this.pushPerson(p);
  }

  private moveToward(p: PathPoint & { phase: number; moving: boolean }, tx: number, ty: number, speed: number, dt: number): number {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.03) {
      p.moving = false;
      return d;
    }
    const step = Math.min(d, speed * dt);
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
    p.moving = step > 0.004;
    p.phase += step * 7.5;
    return d - step;
  }

  private updateQueue(dt: number) {
    const gates = this.portalLayout;
    const q = this.queue;
    const span = TAU / this.N;
    const turn = ((-this.doorTheta % TAU) + TAU) % TAU / span;
    const k = Math.floor(turn) % this.N;
    const f = turn - Math.floor(turn);
    const entranceOpen = !this.jam && Math.abs(this.omega) > 0.001 && f > ENTRANCE_OPEN && f < 1 - ENTRANCE_OPEN;
    const counts = gates.map(() => 0);
    const candidates: { index: number; score: number }[][] = gates.map(() => []);
    for (const gate of gates) this.boardCooldowns[gate.index] = Math.max(0, this.boardCooldowns[gate.index] - dt);

    for (let i = 0; i < q.length; i++) {
      const p = q[i];
      if (p.state !== 'queue') continue;
      if (p.alpha < 1) p.alpha = Math.min(1, p.alpha + dt * 3);
      const po = clamp(p.portal, 0, gates.length - 1);
      const gate = gates[po];
      const sp = this.slotFor(counts[po]++, po);
      this.moveToward(p, sp.x + p.jx, sp.y + p.jy, p.speed, dt);
      if (!entranceOpen || this.boardCooldowns[po] > 0) continue;
      const dx = p.x - gate.start;
      const dy = Math.abs(p.y - gate.y);
      if (dx < -0.35 || dx > 3.4 || dy > approachHalfWidth(gate, p.x) + 0.45) continue;
      candidates[po].push({ index: i, score: Math.max(0, dx) + dy * 0.36 });
    }

    const boarded: number[] = [];
    for (const gate of gates) {
      const comp = gate.index * this.N + k;
      const riders = this.comps[comp];
      const list = candidates[gate.index];
      if (!riders || list.length === 0 || riders.length >= gate.capacity) continue;
      list.sort((a, b) => a.score - b.score);
      const batch = Math.min(gate.lanes, gate.capacity - riders.length, list.length);
      for (let j = 0; j < batch; j++) {
        const index = list[j].index;
        const person = q[index];
        const seat = riders.length;
        person.state = 'boarding';
        person.portal = gate.index;
        person.comp = comp;
        person.rel = clamp(f + (seat % 3 - 1) * 0.16, 0.15, 0.85) * span;
        person.rad = gate.radius * (0.37 + (Math.floor(seat / 3) % 5) * 0.105 + (seat % 2) * 0.055);
        person.t = 0;
        riders.push(person);
        boarded.push(index);
      }
      this.burst(gate.start + 0.8, gate.y, 0.3, 'dust', 1);
      this.boardCooldowns[gate.index] = 0.045 / this.bladeDef.boardSpeed;
    }
    if (boarded.length) for (const index of boarded.sort((a, b) => b - a)) q.splice(index, 1);
  }

  private updateRiders(dt: number) {
    const span = TAU / this.N;
    const boardSpeed = this.bladeDef.boardSpeed;
    const per = this.N;
    const gates = this.portalLayout;
    const turn = this.omega * dt;
    for (let comp = 0; comp < this.comps.length; comp++) {
      const gate = gates[Math.floor(comp / per)];
      const arr = this.comps[comp];
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        const a = this.doorTheta + (comp % per) * span + p.rel;
        const tx = Math.cos(a) * p.rad;
        const ty = gate.y + Math.sin(a) * p.rad;
        if (p.state === 'boarding') {
          p.t += dt;
          const left = this.moveToward(p, tx, ty, p.speed * (1.9 + (gate.level - 1) * 0.2) * boardSpeed, dt);
          if (left < 0.14 || p.t > 0.8) {
            p.state = 'riding';
            p.x = tx;
            p.y = ty;
            p.moving = false;
          }
        } else {
          p.x = tx;
          p.y = ty;
          const swept = ((Math.sign(turn) * (Math.PI - (a - turn))) % TAU + TAU) % TAU;
          if (Math.abs(norm(a - Math.PI)) < this.exitHalf || (turn !== 0 && swept < Math.abs(turn))) {
            arr.splice(i, 1);
            this.exitPerson(p);
          }
        }
      }
    }
    const spin = Math.abs(this.omega);
    const thr = this.flingSpeed;
    if (spin * this.maxPortalRadius > thr) {
      const dir = this.omega >= 0 ? 1 : -1;
      for (let comp = 0; comp < this.comps.length; comp++) {
        const speedRatio = spin * gates[Math.floor(comp / per)].radius / thr;
        if (speedRatio <= 1) continue;
        const prob = Math.min(0.9, (speedRatio - 1) * 2.5 * dt);
        const arr = this.comps[comp];
        for (let i = arr.length - 1; i >= 0; i--) {
          const p = arr[i];
          if (p.x < 0.1 || Math.random() >= prob) continue;
          const a = this.doorTheta + (comp % per) * span + p.rel;
          const sp = Math.min(Math.abs(this.omega) * p.rad, 30);
          const tvx = -Math.sin(a) * dir;
          if (tvx < 0.25) continue;
          arr.splice(i, 1);
          this.flingPerson(p, tvx * sp * 0.75 + Math.cos(a) * sp * 0.35, Math.cos(a) * dir * sp * 0.75 + Math.sin(a) * sp * 0.35, dir);
        }
      }
    }
  }

  private exitPerson(p: Person) {
    const gain = p.value * this.fee * p.feeMul;
    this.addMoney(gain);
    this.state.humanityIn += p.value;
    this.state.runAdmitted += p.value;
    if (!this.state.rankingExcluded && !this.adminUnlocked) {
      this.state.rankedAdmissions += p.value;
    }
    if (this.state.tutorialStep === 'admit') this.setTutorialStep('upgrade');
    const gate = this.portalLayout[clamp(p.portal, 0, this.portals - 1)];
    const yP = gate.y;
    if (p.kind === 'idol') {
      this.popup(0, yP, gate.height + 1.6, `IDOLE !  +${fmt(gain)} $`, 'vip');
      this.burst(0, yP, gate.height + 0.6, 'confetti', 10);
      this.audio.bell();
    } else if (p.kind === 'guide' || p.kind === 'parader') {
      this.popup(0, yP, gate.height + 1.1, `+${fmt(gain)} $`, 'vip');
      this.burst(0, yP, gate.height + 0.5, 'coin', 3);
    } else if (Math.random() < 0.12) {
      this.popup(0, yP, gate.height + 0.8, `+${fmt(gain)} $`, 'coin');
    }
    this.burst(0, yP, gate.height + 0.4, 'coin', 3);
    this.audio.ding();
    p.state = 'exiting';
    p.exitStage = 1;
    p.inside = true;
    p.t = 0;
    p.tx = -gate.radius - 1.1;
    p.ty = yP * 0.55;
  }

  private txFor(p: Person) {
    return -2.6 + (p.id % 5) * 0.35;
  }

  private flingPerson(p: Person, vx: number, vy: number, s: number) {
    p.state = 'flung';
    p.t = 0;
    p.z = 0.01;
    p.vx = vx;
    p.vy = vy;
    p.vz = 3.2 + Math.abs(this.omega) * 0.22;
    p.spinDir = s;
    p.rot = 0;
    this.comboWindow = 2 * (this.contractDef?.comboWindowMul ?? 1);
    this.combo = this.time - this.lastFlingT < this.comboWindow ? this.combo + 1 : 1;
    this.lastFlingT = this.time;
    this.comboT = this.comboWindow;
    const st = this.state.stats;
    st.flung += p.value;
    if (this.combo > st.maxCombo) st.maxCombo = this.combo;
    const bonus = this.fee * p.value * Math.min(this.combo, 8) * 0.25 * this.bladeDef.flingBonus * (this.contractDef?.flingBonusMul ?? 1);
    this.addMoney(bonus);
    if (this.combo >= 2) {
      if ([5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200].includes(this.combo) || this.combo % 50 === 0) {
        this.popup(p.x, p.y, 1.8, `COMBO ×${this.combo}  +${fmt(bonus)} $`, 'combo');
      }
      this.audio.combo(Math.min(this.combo, 12));
    } else {
      this.popup(p.x, p.y, 1.6, `+${fmt(bonus)} $`, 'coin');
    }
    this.burst(p.x, p.y, 1, 'star', 4);
    this.shake = Math.min(this.reducedMotion ? 2 : 7, this.shake + 2.2);
    this.audio.whoosh();
  }

  private updatePeople(dt: number) {
    let remove = false;
    const minX = this.R + 0.9;
    for (const p of this.people) {
      switch (p.state) {
        case 'flung': {
          p.t += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vz -= 24 * dt;
          p.rot += p.spinDir * 9 * dt;
          if (p.z <= 0) {
            p.z = 0;
            p.state = 'stunned';
            p.t = 0;
            if (p.x < minX) p.x = minX;
            p.y = clamp(p.y, -this.W - 0.5, this.W + 0.5);
            this.burst(p.x, p.y, 0.05, 'dust', 3);
            this.audio.thud();
          }
          break;
        }
        case 'stunned':
          p.t += dt;
          if (p.t > 1.3) {
            p.state = 'queue';
            p.t = 0;
            this.queue.push(p);
          }
          break;
        case 'exiting':
          p.t += dt;
          if (p.exitStage === 1) {
            // traverse the shop from behind the door towards the side exit (hidden by the walls)
            this.moveToward(p, this.txFor(p), -this.W + 1.2, p.speed * 1.25, dt);
            if (p.t > 1.1) {
              p.exitStage = 2;
              p.t = 0;
              p.inside = false;
              p.x = -2.6;
              p.y = this.W + 1.15;
              this.burst(p.x, p.y, 0.4, 'dust', 2);
            }
          } else {
            // out on the sidewalk on the other side of the shop, walking away
            const lane = this.W + 1.15 + (p.id % 4) * 0.32;
            this.moveToward(p, 26, lane, p.speed * 2.3, dt);
            if (p.x > 10.5) p.state = 'gone';
          }
          break;
        case 'parachuting': {
          p.z -= 3.2 * dt;
          const idx = this.queue.indexOf(p);
          const s = this.slotFor(idx < 0 ? this.queue.length : Math.floor(idx / this.portals), p.portal);
          this.steer(p, s.x, s.y, 1.6, dt);
          if (p.z <= 0) {
            p.z = 0;
            p.state = 'queue';
            this.burst(p.x, p.y, 0.05, 'dust', 3);
          }
          break;
        }
        default:
          break;
      }
      if (p.state === 'gone') remove = true;
    }
    if (remove) this.people = this.people.filter((p) => p.state !== 'gone');
  }

  private checkStage() {
    const idx = this.computeStage();
    if (idx !== this.stageIdx) {
      const gained = Math.max(1, idx - this.stageIdx);
      this.stageIdx = idx;
      for (let i = 0; i < gained; i++) this.state.stats.stageTimes.push(this.state.stats.playTime);
      const energyGain = Math.floor(LEVEL_ENERGY * gained * this.mode.energy);
      this.state.spin += energyGain;
      this.toast(
        `Niveau ${this.level} · ${STAGES[idx].name}`,
        `Flux et prix ×${STAGE_MULT.toFixed(2).replace('.', ',')} · +${energyGain} énergie de rotation`,
      );
      this.shake = this.reducedMotion ? 2 : 8;
      this.flash = this.reducedMotion ? 0.25 : 0.7;
      this.cameraPulse = 1;
      this.levelFx = 1;
      this.popup(0, 0, this.buildingH + 1, `NIVEAU ${this.level}`, 'vip');
      this.popup(0, 0, this.buildingH - 0.4, STAGES[idx].name, 'info');
      for (let i = 0; i < 5; i++) this.burst((Math.random() - 0.5) * this.R, this.portalY(i % this.portals), this.doorH + 1 + Math.random(), 'confetti', 8);
      this.audio.fanfare();
    }
  }

  private updateEffects(dt: number) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.t += dt;
      if (p.t >= p.life) this.popups.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.t += dt;
      if (q.t >= q.life) {
        this.particles.splice(i, 1);
        continue;
      }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.vz -= 12 * dt;
      if (q.z < 0) q.z = 0;
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].t += dt;
      if (this.toasts[i].t > 4.6) this.toasts.splice(i, 1);
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      if (this.time - this.trail[i].t > 0.45) this.trail.splice(i, 1);
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.4);
    if (this.cameraPulse > 0) this.cameraPulse = Math.max(0, this.cameraPulse - dt * 2.2);
    if (this.levelFx > 0) this.levelFx = Math.max(0, this.levelFx - dt * 0.6);
    const sh = this.reducedMotion ? 0 : this.shake;
    this.shakeX = (Math.random() - 0.5) * 2 * sh;
    this.shakeY = (Math.random() - 0.5) * 2 * sh;
  }
}
