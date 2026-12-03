export const PORTAL_NAMES = ['Atlas', 'Horizon', 'Titan', 'Orbite', 'Zénith', 'Nova', 'Cosmos', 'Infini'] as const;
export const PORTAL_BUILD_LEVELS = [1, 2, 3, 6, 10, 16, 24, 35] as const;
export const PORTAL_BUILD_COSTS = [0, 3000, 33000, 9_000_000, 2_500_000_000, 80_000_000_000, 2_500_000_000_000, 90_000_000_000_000] as const;

export const PORTAL_TIERS = [
  { stage: 1, cost: 0, lanes: 1, width: 2.1, length: 5, size: 1, seats: 0 },
  { stage: 1, cost: 48, lanes: 2, width: 3.7, length: 7.5, size: 1.13, seats: 1 },
  { stage: 2, cost: 340, lanes: 2, width: 5.2, length: 10, size: 1.26, seats: 2 },
  { stage: 4, cost: 6400, lanes: 3, width: 7, length: 13.5, size: 1.4, seats: 3 },
  { stage: 7, cost: 280_000, lanes: 4, width: 9.6, length: 17.5, size: 1.55, seats: 5 },
  { stage: 10, cost: 24_000_000, lanes: 5, width: 12, length: 23, size: 1.72, seats: 7 },
  { stage: 14, cost: 180_000_000, lanes: 6, width: 14, length: 27, size: 1.9, seats: 9 },
  { stage: 22, cost: 1_800_000_000, lanes: 7, width: 16, length: 31, size: 2.08, seats: 11 },
  { stage: 32, cost: 18_000_000_000, lanes: 8, width: 18, length: 35, size: 2.26, seats: 13 },
] as const;

export const MAX_PORTALS = PORTAL_NAMES.length;
export const MAX_PORTAL_LEVEL = PORTAL_TIERS.length;

export interface PortalLayout {
  index: number;
  name: string;
  level: number;
  lanes: number;
  radius: number;
  height: number;
  capacity: number;
  start: number;
  end: number;
  mouth: number;
  halfWidth: number;
  extent: number;
  y: number;
}

export function portalRank(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_PORTAL_LEVEL - 1, Math.floor(value)))
    : 0;
}

export function makePortalLayout(count: number, ranks: readonly number[], radius: number, height: number, seats: number): PortalLayout[] {
  let edge = 0;
  const gates = PORTAL_NAMES.slice(0, count).map((name, index) => {
    const rank = portalRank(ranks[index]);
    const tier = PORTAL_TIERS[rank];
    const r = radius * tier.size;
    const halfWidth = tier.width / 2;
    const extent = Math.max(r + 0.72, halfWidth + 0.95);
    const y = edge + extent;
    edge += 2 * extent;
    return {
      index, name, level: rank + 1, lanes: tier.lanes, y, radius: r, height: height + rank * 0.42,
      capacity: seats + tier.seats, start: r + 0.25, end: r + tier.length,
      halfWidth, mouth: Math.min(halfWidth, 0.68 * r), extent,
    };
  });
  for (const gate of gates) gate.y -= edge / 2;
  return gates;
}

export function approachHalfWidth(gate: PortalLayout, x: number): number {
  const blend = Math.max(0, Math.min(1, (x - gate.start) / Math.min(5, (gate.end - gate.start) * 0.62)));
  return gate.mouth + (gate.halfWidth - gate.mouth) * blend;
}

export const portalNumber = (index: number) => String(index + 1).padStart(2, '0');