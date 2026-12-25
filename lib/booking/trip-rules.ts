/**
 * Règles des demandes de trajet, partagées par la page de réservation, le serveur,
 * les e-mails, l'administration et les PDF (aucune dépendance serveur).
 */

/* ------------------------------- aller-retour ------------------------------ */

/** Retour au plus tard J+3. */
export const ROUND_TRIP_MAX_DAYS = 3;

/** Un palier de supplément : jusqu'à `upToKm` km compris (null = sans limite, dernier palier). */
export interface RoundTripTier {
  upToKm: number | null;
  ttc: number;
}

/** Règles de prix de l'aller-retour, modifiables dans l'administration (Tarifs > Aller-retour). */
export interface RoundTripRules {
  /** Pas d'aller-retour sous cette distance totale (CA + trajet aller + trajet retour + CA). */
  minKm: number;
  /**
   * Supplément (€ TTC) selon la distance totale, de jour comme de nuit et quel que soit le jour
   * du retour (J à J+3).
   */
  tiers: RoundTripTier[];
  /** Un aller-retour ne coûte jamais plus que deux allers simples. */
  capAtTwoOneWays: boolean;
}

/** Utilisées tant que rien n'est enregistré dans l'administration. */
export const DEFAULT_ROUND_TRIP_RULES: RoundTripRules = {
  minKm: 90,
  tiers: [
    { upToKm: 180, ttc: 0 },
    { upToKm: 270, ttc: 20 },
    { upToKm: 495, ttc: 60 },
    { upToKm: 720, ttc: 105 },
    { upToKm: null, ttc: 140 },
  ],
  capAtTwoOneWays: false,
};

const ROUND_TRIP_MAX_TIERS = 12;
const isKm = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 5000;

/** Pourquoi ces règles ne peuvent pas être enregistrées (null si elles sont valables). */
export function roundTripRulesProblem(value: unknown): string | null {
  if (!value || typeof value !== 'object') return 'Format invalide';
  const { minKm, tiers, capAtTwoOneWays } = value as Record<string, unknown>;
  if (!isKm(minKm)) return 'Distance minimum : indiquez un nombre entier de km';
  if (typeof capAtTwoOneWays !== 'boolean') return 'Format invalide';
  if (!Array.isArray(tiers) || tiers.length === 0) return 'Indiquez au moins un palier';
  if (tiers.length > ROUND_TRIP_MAX_TIERS) return `${ROUND_TRIP_MAX_TIERS} paliers au maximum`;

  let from = minKm;
  for (const [i, tier] of tiers.entries()) {
    const { upToKm, ttc } = (tier ?? {}) as Record<string, unknown>;
    const name = `Palier ${i + 1}`;
    if (typeof ttc !== 'number' || !Number.isFinite(ttc) || ttc < 0 || ttc > 1000) {
      return `${name} : indiquez un supplément entre 0 et 1000 €`;
    }
    if (i === tiers.length - 1) {
      if (upToKm !== null) return 'Le dernier palier doit rester sans limite de km';
    } else {
      if (!isKm(upToKm)) return `${name} : indiquez un nombre entier de km`;
      if (upToKm <= from) return `${name} : la limite doit être supérieure à ${from} km`;
      from = upToKm;
    }
  }
  return null;
}

/** Règles nettoyées (centimes arrondis, champs inconnus retirés), ou null si elles sont invalides. */
export function parseRoundTripRules(value: unknown): RoundTripRules | null {
  if (roundTripRulesProblem(value)) return null;
  const { minKm, tiers, capAtTwoOneWays } = value as RoundTripRules;
  return {
    minKm,
    tiers: tiers.map(({ upToKm, ttc }) => ({ upToKm, ttc: Math.round(ttc * 100) / 100 })),
    capAtTwoOneWays,
  };
}

/** Distance totale d'un aller-retour : le chauffeur vient, fait les deux sens, puis rentre. */
export const roundTripDistanceKm = (distanceCA: number, distanceTP: number) => 2 * distanceCA + 2 * distanceTP;

export function roundTripSupplement(totalKm: number, rules: RoundTripRules): number {
  if (totalKm < rules.minKm) return 0;
  return rules.tiers.find((tier) => tier.upToKm === null || totalKm <= tier.upToKm)?.ttc ?? 0;
}

/** Nombre de jours calendaires entre deux dates « AAAA-MM-JJ… ». */
export function calendarDaysBetween(from: string | Date, to: string | Date): number {
  const day = (d: string | Date) => Date.parse((d instanceof Date ? d.toISOString() : d).slice(0, 10));
  return Math.round((day(to) - day(from)) / 86_400_000);
}

const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Message à afficher si l'aller-retour demandé n'est pas possible (null si tout va bien). */
export function roundTripProblem(r: {
  pickupDate: string | Date;
  pickupTime: string;
  returnDate?: string | Date | null;
  returnTime?: string | null;
  totalKm?: number | null;
  minKm: number;
}): string | null {
  if (r.totalKm != null && Number.isFinite(r.totalKm) && r.totalKm < r.minKm) {
    return `L'aller-retour n'est pas proposé en dessous de ${r.minKm} km au total. Merci de réserver un aller simple.`;
  }
  // « Date invalide » ne doit pas passer : ses comparaisons sont toujours fausses
  if (!r.returnDate || !r.returnTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.returnTime)) {
    return "Merci d'indiquer la date et l'heure du retour.";
  }
  const days = calendarDaysBetween(r.pickupDate, r.returnDate);
  if (days < 0 || days > ROUND_TRIP_MAX_DAYS) {
    return `Le retour doit avoir lieu le jour même ou au plus tard ${ROUND_TRIP_MAX_DAYS} jours après l'aller.`;
  }
  if (days === 0 && minutesOf(r.returnTime) <= minutesOf(r.pickupTime)) {
    return "L'heure du retour doit être après l'heure de l'aller.";
  }
  return null;
}

/* --------------------------------- forfaits -------------------------------- */

/** « Forfait 1H30 / 135 km » */
export function forfaitLabel(hours: number, maxKm: number): string {
  const h = Math.floor(hours);
  const min = Math.round((hours - h) * 60);
  return `Forfait ${h}H${String(min).padStart(2, '0')} / ${maxKm} km`;
}

/** Plus petit forfait dont le kilométrage couvre le trajet (CA + TP + CA). */
export function suggestForfait<T extends { maxKm: number }>(forfaits: T[], km: number | null): T | null {
  if (km == null) return null;
  return [...forfaits].sort((a, b) => a.maxKm - b.maxKm).find((f) => f.maxKm >= km) ?? null;
}

/* --------------------------------- affichage ------------------------------- */

interface BookingLike {
  serviceType?: string | null;
  tripType?: string | null;
  pickupDate: string | Date;
  returnDate?: string | Date | null;
  returnTime?: string | null;
  totalPriceTTC?: string | number | null;
  distance?: string | number | null;
  distanceCA?: string | number | null;
  distanceTP?: string | number | null;
  distanceReturn?: string | number | null;
}

const longDate = (d: string | Date) =>
  new Date(d).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  });

/** Date et heure du retour d'un aller-retour (null pour un aller simple). */
export function describeReturn(b: BookingLike): string | null {
  if (b.tripType !== 'round-trip') return null;
  const date = longDate(b.returnDate ?? b.pickupDate);
  const sameDay = isSameDayReturn(b) ? ' (le jour même)' : '';
  return b.returnTime ? `${date} à ${b.returnTime}${sameDay}` : `${date}${sameDay}`;
}

const isSameDayReturn = (b: BookingLike) => !b.returnDate || calendarDaysBetween(b.pickupDate, b.returnDate) === 0;

const shortDate = (d: string | Date) => new Date(d).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });

/** Ligne du bon de commande : « Retour le jour même le 16/12/2026 à 10:00 » (null pour un aller simple). */
export function returnLine(b: BookingLike): string | null {
  if (b.tripType !== 'round-trip') return null;
  return `Retour ${isSameDayReturn(b) ? 'le jour même ' : ''}le ${shortDate(b.returnDate ?? b.pickupDate)}${
    b.returnTime ? ` à ${b.returnTime}` : ''
  }`;
}

/** Distance du trajet client : les deux sens pour un aller-retour. */
export function passengerKm(b: BookingLike): number | null {
  const tp = Number(b.distanceTP ?? b.distance);
  if (!Number.isFinite(tp) || tp <= 0) return null;
  return Math.round(tp * (b.tripType === 'round-trip' ? 2 : 1) * 10) / 10;
}

/** Distance parcourue par le chauffeur, approche et retour au dépôt compris (CA + TP + CA). */
export function driverKm(b: BookingLike): number | null {
  const ca = Number(b.distanceCA);
  const tp = Number(b.distanceTP);
  const back = Number(b.distanceReturn);
  if (b.distanceCA == null || b.distanceTP == null || ![ca, tp, back].every(Number.isFinite)) return null;
  const total = b.tripType === 'round-trip' ? roundTripDistanceKm(ca, tp) : ca + tp + back;
  return Math.round(total * 10) / 10;
}

/** Demande de forfait à laquelle MobiService VTC n'a pas encore donné de prix. */
export function isAwaitingForfaitPrice(b: BookingLike): boolean {
  return b.serviceType === 'hourly' && !(Number(b.totalPriceTTC) > 0);
}

/** Mode de règlement choisi par le client (toujours à bord, auprès du chauffeur). */
export function paymentLabel(method?: string | null): string {
  if (method === 'cash') return 'Espèces, à bord';
  if (method === 'stripe' || method === 'card') return 'Carte bancaire, à bord';
  return 'À convenir';
}
