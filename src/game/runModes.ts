export const RUN_MODES = [
  {
    id: 'express', name: 'Express', duration: 'Environ 30 min',
    description: 'Un rythme rapide, mais des achats et des paliers plus exigeants.',
    price: 1.15, visitors: 0.82, income: 0.78, milestones: 0.82, portalLevels: -2, reopen: 0.5,
  },
  {
    id: 'classic', name: 'Classique', duration: 'Environ 1 h',
    description: 'Tarifs et progression équilibrés.',
    price: 1.85, visitors: 0.74, income: 0.91, milestones: 1, portalLevels: 0, reopen: 1,
  },
  {
    id: 'marathon', name: 'Marathon', duration: 'Environ 2 h',
    description: 'Investissements plus coûteux et paliers plus exigeants.',
    price: 2.85, visitors: 0.64, income: 0.80, milestones: 1.32, portalLevels: 2, reopen: 1.5,
  },
] as const;

export type RunMode = (typeof RUN_MODES)[number]['id'];

export function getRunMode(value: unknown) {
  return RUN_MODES.find((mode) => mode.id === value) ?? RUN_MODES[1];
}