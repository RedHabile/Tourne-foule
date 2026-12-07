import { MAX_PORTALS, PORTAL_BUILD_LEVELS, PORTAL_NAMES } from './portals';
// No artificial population ceiling: the game keeps running instead of ending at a fixed humanity total.
export const HUMANITY = Number.MAX_VALUE;
// Keep these keys stable so the rename does not reset existing saves.
export const SAVE_KEY = 'round-and-round-inc-save-v1';
export const ADMIN_KEY = 'round-and-round-inc-admin-v1';
export const FLING_SPEED = 18; // tangential speed (units/s) above which people get flung
export const CAP_VISIBLE = 48; // au-delà, chaque silhouette représente plusieurs personnes // max visible walk-ins per second (beyond that, each figure counts for more)
export const ENTRANCE_OPEN = 0.05; // fraction of a compartment that must be clear of blades
export const EXIT_HALF = 0.42; // rad half-window around the exit where riders leave
export const DOOR_BASE_R = 2;
export const REOPEN_MIN = 4000;

export const motorSpeed = (level: number) => level > 0 ? 0.9 + 0.55 * level : 0;

export type UpgradeId = 'promotion' | 'fees' | 'gears' | 'auto' | 'doorSize' | 'portals' | 'exit' | 'blades' | 'groups' | 'maintenance';
export type BladeId = 'straight' | 'scoop' | 'impeller' | 'spiral' | 'turbine';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  effect: (lvl: number) => string;
  base: number;
  growth: number;
  max: number;
  key: string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'promotion',
    name: 'Promotion',
    desc: 'Fait connaître la boutique : davantage de visiteurs arrivent.',
    effect: (l) => `Flux de visiteurs ×${(1.3 ** l).toFixed(2).replace('.', ',')}`,
    base: 18,
    growth: 1.9,
    max: 100,
    key: '1',
  },
  {
    id: 'fees',
    name: 'Droits d’entrée',
    desc: 'Augmente le prix payé par chaque personne qui entre.',
    effect: (l) => `Prix par personne ×${(1.3 ** l).toFixed(2).replace('.', ',')}`,
    base: 16,
    growth: 1.9,
    max: 100,
    key: '2',
  },
  {
    id: 'gears',
    name: 'Engrenages',
    desc: 'Le geste de la main est amplifié et le volant tourne plus longtemps.',
    effect: (l) => `Geste +${l * 12} % · volant +${l * 15} %`,
    base: 36,
    growth: 2.3,
    max: 14,
    key: '3',
  },
  {
    id: 'auto',
    name: 'Entraînement automatique',
    desc: 'Installe un moteur qui fait tourner les portiques sans votre aide. Sans moteur, la rotation est manuelle.',
    effect: (l) => (l === 0 ? 'Rotation manuelle' : `${motorSpeed(l).toFixed(1).replace('.', ',')} rad/s de base`),
    base: 220,
    growth: 1.95,
    max: 30,
    key: '4',
  },
  {
    id: 'doorSize',
    name: 'Agrandissement du magasin',
    desc: 'Agrandit le bâtiment et tous les portiques. Chaque compartiment gagne une place.',
    effect: (l) => `Rayon +${l * 12} % · ${2 + l} places de base`,
    base: 180,
    growth: 2.7,
    max: 8,
    key: '5',
  },
  {
    id: 'portals',
    name: 'Nouveaux portiques',
    desc: 'Ajoutez une entrée tournante et ses voies à la façade. De nouveaux portiques deviennent constructibles en montant de niveau.',
    effect: (l) => PORTAL_NAMES[l + 1] ? `Niv. ${PORTAL_BUILD_LEVELS[l + 1]} : ${PORTAL_NAMES[l + 1]}` : 'Toutes les entrées sont ouvertes',
    base: 3000,
    growth: 11,
    max: MAX_PORTALS - 1,
    key: '8',
  },
  {
    id: 'exit',
    name: 'Sortie express',
    desc: 'Élargit la sortie du magasin : les clients évacués libèrent plus vite les compartiments et la boutique désemplit plus vite.',
    effect: (l) => `Fenêtre de sortie +${l * 14} %`,
    base: 190,
    growth: 2.55,
    max: 30,
    key: '9',
  },
  {
    id: 'blades',
    name: 'Remplacement des lames',
    desc: 'Installe un modèle de lames plus efficace. Les gens dans la porte sont débarqués.',
    effect: () => '',
    base: 0,
    growth: 1,
    max: 4,
    key: '6',
  },
  {
    id: 'groups',
    name: 'Admission en groupe',
    desc: 'Les familles entrent ensemble et paient 1,5× par personne.',
    effect: (l) =>
      l === 0 ? 'Aucun groupe' : `${Math.round(15 * l)} % de groupes · jusqu’à ${1 + l} personnes`,
    base: 550,
    growth: 2.9,
    max: 5,
    key: '7',
  },
  {
    id: 'maintenance',
    name: 'Maintenance intelligente',
    desc: 'Réduit les pannes, puis installe une réparation automatique. Au niveau maximal, les portiques ne tombent plus en panne.',
    effect: (l) => {
      const repairTimes = [26, 22, 18, 14, 10, 6, 3];
      if (l === 0) return 'Réparation auto en 26 s';
      if (l === 7) return 'Aucune panne';
      const rarity = [0, 25, 45, 60, 75, 90, 90][l] ?? 90;
      return `Pannes ${rarity} % moins fréquentes · réparation en ${repairTimes[l]} s`;
    },
    base: 900,
    growth: 2.65,
    max: 7,
    key: '0',
  },
];

export interface BladeDef {
  id: BladeId;
  name: string;
  desc: string;
  cost: number;
  count: number;
  capacity: number;
  flingMul: number;
  feeMul: number;
  flingBonus: number;
  handMul: number;
  boardSpeed: number;
}

export const BLADE_ORDER: BladeId[] = ['straight', 'scoop', 'impeller', 'spiral', 'turbine'];

export const BLADES: Record<BladeId, BladeDef> = {
  straight: {
    id: 'straight',
    name: 'Lames droites',
    desc: 'Les lames d’origine. Simples et efficaces.',
    cost: 0,
    count: 4,
    capacity: 0,
    flingMul: 1,
    feeMul: 1,
    flingBonus: 1,
    handMul: 1,
    boardSpeed: 1,
  },
  scoop: {
    id: 'scoop',
    name: 'Lames cuillères',
    desc: 'Creuses, elles retiennent mieux les gens. Capacité +1, éjections plus rares.',
    cost: 1500,
    count: 4,
    capacity: 1,
    flingMul: 1.5,
    feeMul: 1,
    flingBonus: 1,
    handMul: 1,
    boardSpeed: 1,
  },
  impeller: {
    id: 'impeller',
    name: 'Impulseurs',
    desc: 'Des palettes qui poussent les gens : embarquement 2× plus rapide, prix +10 %.',
    cost: 22000,
    count: 4,
    capacity: 0,
    flingMul: 1.1,
    feeMul: 1.1,
    flingBonus: 1,
    handMul: 1.1,
    boardSpeed: 2.2,
  },
  spiral: {
    id: 'spiral',
    name: 'Lames spirales',
    desc: 'Elles catapultent les gens… qui paient le spectacle. Éjections faciles, bonus ×3.',
    cost: 300000,
    count: 4,
    capacity: 0,
    flingMul: 0.7,
    feeMul: 1.25,
    flingBonus: 3,
    handMul: 1.15,
    boardSpeed: 1.2,
  },
  turbine: {
    id: 'turbine',
    name: 'Turbine',
    desc: 'Huit compartiments solides. Capacité +1, quasi impossible d’éjecter, mais lourd.',
    cost: 5000000,
    count: 8,
    capacity: 1,
    flingMul: 2.2,
    feeMul: 1.15,
    flingBonus: 1,
    handMul: 0.75,
    boardSpeed: 1,
  },
};

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  base: number;
  growth: number;
  max: number;
}

export const PERKS: PerkDef[] = [
  { id: 'hand', name: 'Main de fer', desc: 'Efficacité du geste +7 % par rang', base: 8, growth: 2.2, max: 8 },
  { id: 'coast', name: 'Roulement huilé', desc: 'Le volant tourne 8 % plus longtemps par rang', base: 10, growth: 2.2, max: 6 },
  { id: 'marketing', name: 'Marketing', desc: 'Flux de visiteurs +6 % par rang', base: 8, growth: 2.25, max: 8 },
  { id: 'ticket', name: 'Billetterie', desc: 'Droits d’entrée +6 % par rang', base: 8, growth: 2.25, max: 8 },
  { id: 'motor', name: 'Moteur', desc: 'Vitesse automatique +6 % par rang', base: 12, growth: 2.3, max: 6 },
  { id: 'mason', name: 'Maçonnerie', desc: 'Commencer avec une porte un peu plus grande', base: 24, growth: 3, max: 2 },
  { id: 'architect', name: 'Architecte', desc: 'Commencer chaque série avec un portique supplémentaire', base: 45, growth: 14, max: 1 },
  { id: 'reserve', name: 'Réserve d’énergie', desc: '+1 énergie de rotation à chaque réouverture par rang', base: 18, growth: 2.25, max: 8 },
  { id: 'groups', name: 'Accueil des groupes', desc: '+1,5 point de probabilité de groupes par rang', base: 16, growth: 2.35, max: 8 },
  { id: 'repair', name: 'Maintenance préventive', desc: 'Les pannes arrivent 8 % moins souvent par rang', base: 22, growth: 2.4, max: 8 },
  { id: 'prestige', name: 'Réputation', desc: '+1 % au multiplicateur économique des niveaux par rang', base: 35, growth: 2.5, max: 8 },
];

export interface ContractDef {
  id: string;
  name: string;
  desc: string;
  groupMul: number;
  rateMul: number;
  feeMul: number;
  flingMul: number;
  handCapMul: number;
  flingBonusMul: number;
  comboWindowMul: number;
}

export const CONTRACTS: ContractDef[] = [
  {
    id: 'family',
    name: 'Contrat familial',
    desc: 'Groupes ×2 · flux +20 % · droits −20 %',
    groupMul: 2,
    rateMul: 1.2,
    feeMul: 0.8,
    flingMul: 1,
    handCapMul: 1,
    flingBonusMul: 1,
    comboWindowMul: 1,
  },
  {
    id: 'express',
    name: 'Contrat express',
    desc: 'Seuil d’éjection +30 % · geste max +20 % · droits −15 %',
    groupMul: 1,
    rateMul: 1,
    feeMul: 0.85,
    flingMul: 1.3,
    handCapMul: 1.2,
    flingBonusMul: 1,
    comboWindowMul: 1,
  },
  {
    id: 'luxe',
    name: 'Contrat de luxe',
    desc: 'Droits d’entrée +50 % · flux −30 %',
    groupMul: 1,
    rateMul: 0.7,
    feeMul: 1.5,
    flingMul: 1,
    handCapMul: 1,
    flingBonusMul: 1,
    comboWindowMul: 1,
  },
  {
    id: 'show',
    name: 'Contrat spectacle',
    desc: 'Éjections rapportent ×3 · combos plus longs · seuil −20 %',
    groupMul: 1,
    rateMul: 1,
    feeMul: 1,
    flingMul: 0.8,
    handCapMul: 1,
    flingBonusMul: 3,
    comboWindowMul: 1.6,
  },
];

export interface StageDef {
  name: string;
  min: number;
  W: number;
  D: number;
  H: number;
}

/** Les 14 premiers échelons racontent l'expansion, puis la progression continue sur 1 000 niveaux. */
export const STAGES: StageDef[] = [
  { name: 'Boutique de quartier', min: 0, W: 8, D: 6, H: 6.5 },
  { name: 'Épicerie de l’angle', min: 600, W: 9, D: 6.5, H: 8 },
  { name: 'Galerie marchande', min: 4_000, W: 10, D: 7.5, H: 11 },
  { name: 'Grand magasin', min: 20_000, W: 12, D: 9, H: 15 },
  { name: 'Gare urbaine', min: 100_000, W: 12, D: 10, H: 18 },
  { name: 'Centre commercial', min: 400_000, W: 13, D: 10, H: 21 },
  { name: 'Quartier d’affaires', min: 1_500_000, W: 13, D: 11, H: 25 },
  { name: 'Tour du siège', min: 6_000_000, W: 14, D: 11, H: 30 },
  { name: 'Aéroport international', min: 25_000_000, W: 15, D: 12, H: 34 },
  { name: 'Métropole', min: 100_000_000, W: 16, D: 12, H: 38 },
  { name: 'Agglomération', min: 400_000_000, W: 17, D: 13, H: 44 },
  { name: 'Toute la ville', min: 1_500_000_000, W: 18, D: 13, H: 50 },
  { name: 'Toute la planète', min: 3_500_000_000, W: 18, D: 14, H: 58 },
  { name: 'Le dernier tour', min: 5_500_000_000, W: 18, D: 14, H: 66 },
];
// Après le dernier palier scénarisé, la boutique continue de grandir sur 500 niveaux.
// Les seuils restent réguliers pour que la progression ne devienne pas impossible.
const LAST_STAGE = STAGES[STAGES.length - 1];
for (let level = STAGES.length; level < 1000; level++) {
  const extra = level - 13;
  STAGES.push({
    name: extra % 10 === 0 ? `Mégastructure ${Math.floor(extra / 10)}` : `Expansion ${extra}`,
    min: LAST_STAGE.min + extra * 1_500_000_000,
    W: Math.min(42, LAST_STAGE.W + extra * 0.045),
    D: Math.min(32, LAST_STAGE.D + extra * 0.035),
    H: Math.min(110, LAST_STAGE.H + extra * 0.08),
  });
}

/** Gain de flux et de prix apporté par chaque nouvel échelon. */
export const STAGE_MULT = 1.12;
/** Énergie de rotation offerte à chaque nouveau niveau. */
export const LEVEL_ENERGY = 2;

export const STAGE_REWARD = (idx: number) => `Flux et droits d’entrée ×${STAGE_MULT ** idx >= 100 ? Math.round(STAGE_MULT ** idx) : (STAGE_MULT ** idx).toFixed(2).replace('.', ',')}`;

/** Personnes affichées simultanément (la foule grandit aussi avec le niveau). */
export const CROWD_OPTIONS = [1200, 2500, 5000, 8000];
/** Minimum de foule visible à chaque niveau (index = niveau - 1). */
export const STAGE_CROWD = [700, 900, 1200, 1600, 2100, 2700, 3400, 4200, 5000, 5800, 6600, 7400, 8200, 9000];

// ---------- helpers ----------
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export function norm(a: number): number {
  a = a % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const neg = n < 0;
  const abs = Math.abs(n);
  let s: string;
  if (abs < 1000) {
    s = abs < 100 && abs % 1 !== 0 ? abs.toFixed(1) : Math.floor(abs).toString();
  } else {
    const e = Math.min(Math.floor(Math.log10(abs) / 3), SUFFIX.length - 1);
    const m = abs / Math.pow(10, 3 * e);
    const digits = m < 10 ? 2 : m < 100 ? 1 : 0;
    s = m.toFixed(digits) + '\u202f' + SUFFIX[e];
  }
  return (neg ? '−' : '') + s.replace('.', ',');
}

const fullFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export function fmtFull(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  return fullFormatter.format(Math.floor(n));
}
export function fmtMoney(n: number): string {
  return fmt(n) + ' $';
}
export function fmtTime(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (v: number) => v.toString().padStart(2, '0');
  return h > 0 ? `${h}h ${pad(m)}m ${pad(s)}s` : `${pad(m)}m ${pad(s)}s`;
}
