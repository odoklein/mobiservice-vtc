/**
 * Grille des forfaits 2026-2027 (€ TTC), d'après le PDF « Grille tarifaire 2026 ».
 * Valeurs de secours : les tarifs saisis dans l'administration sont prioritaires.
 */
export const DEFAULT_FORFAITS: Array<{ hours: number; maxKm: number; day: number; night: number }> = [
  { hours: 0.5, maxKm: 45, day: 55, night: 68.2 },
  { hours: 1, maxKm: 90, day: 110, night: 136.4 },
  { hours: 1.5, maxKm: 135, day: 165, night: 204.6 },
  { hours: 2, maxKm: 180, day: 220, night: 272.8 },
  { hours: 2.5, maxKm: 225, day: 275, night: 341 },
  { hours: 3, maxKm: 270, day: 330, night: 409.2 },
  { hours: 3.5, maxKm: 315, day: 379.5, night: 469.7 },
  { hours: 4, maxKm: 360, day: 429, night: 530.2 },
  { hours: 4.5, maxKm: 405, day: 478.5, night: 590.7 },
  { hours: 5, maxKm: 450, day: 528, night: 651.2 },
  { hours: 5.5, maxKm: 495, day: 577.5, night: 711.7 },
  { hours: 6, maxKm: 540, day: 621.5, night: 761.2 },
  { hours: 6.5, maxKm: 585, day: 665.5, night: 810.7 },
  { hours: 7, maxKm: 630, day: 709.5, night: 860.2 },
  { hours: 7.5, maxKm: 675, day: 753.5, night: 909.7 },
  { hours: 8, maxKm: 720, day: 797.5, night: 959.2 },
];
