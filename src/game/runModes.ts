export const RUN_MODES = [
  {
    id: 'express', name: 'Express', duration: 'Environ 30 min',
    description: 'Un rythme rapide, des achats plus exigeants et des paliers rapprochés.',
    price: 1.5, visitors: 0.68, income: 0.62, milestones: 0.95, portalLevels: -2, reopen: 1.25, energy: 0.65,
  },
  {
    id: 'classic', name: 'Classique', duration: 'Environ 1 h',
    description: 'Tarifs et progression équilibrés.',
    price: 1.85, visitors: 0.74, income: 0.91, milestones: 1, portalLevels: 0, reopen: 1, energy: 1,
  },
  {
    id: 'marathon', name: 'Marathon', duration: 'Environ 1 h 50',
    description: 'Un marathon vivant : événements fréquents et progression moins interminable.',
    price: 2.2, visitors: 0.86, income: 0.88, milestones: 0.68, portalLevels: -2, reopen: 1, energy: 1.05,
  },
] as const;

export type RunMode = (typeof RUN_MODES)[number]['id'];

export function getRunMode(value: unknown) {
  return RUN_MODES.find((mode) => mode.id === value) ?? RUN_MODES[1];
}