/**
 * Offres commerciales de MobiService VTC, appliquées au moment de répondre à une demande :
 *  - « Offre de Bienvenue » : ristourne en euros ;
 *  - « Offre de Fidélité »  : remise en pourcentage.
 *
 * En base, `discountAmount` contient toujours la remise en euros ; `discountPercentage` n'est
 * rempli que pour une offre de fidélité. C'est ce qui distingue les deux offres.
 */

export type OfferType = 'welcome' | 'loyalty';

export interface Offer {
  type: OfferType;
  /** Euros pour l'offre de bienvenue, pourcentage pour l'offre de fidélité. */
  value: number;
}

export const OFFER_VALUES = [5, 10, 15, 20, 25, 30] as const;

export const OFFER_NAMES: Record<OfferType, string> = {
  welcome: 'Offre de Bienvenue',
  loyalty: 'Offre de Fidélité',
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** « -10 € » ou « -10 % » */
export const offerValueLabel = (o: Offer) => `-${o.value} ${o.type === 'welcome' ? '€' : '%'}`;

/** « Offre de Bienvenue (-10 €) » */
export const offerLabel = (o: Offer) => `${OFFER_NAMES[o.type]} (${offerValueLabel(o)})`;

/** Lit l'offre envoyée par l'administration. null : aucune remise ; undefined : offre invalide. */
export function parseOffer(raw: unknown): Offer | null | undefined {
  if (raw === null || raw === undefined) return null;
  const { type, value } = raw as { type?: unknown; value?: unknown };
  if (type !== 'welcome' && type !== 'loyalty') return undefined;
  if (!(OFFER_VALUES as readonly unknown[]).includes(value)) return undefined;
  return { type, value: value as number };
}

interface PricedBooking {
  totalPriceTTC: string | number;
  totalPriceHT?: string | number | null;
  tvaAmount?: string | number | null;
  discountPercentage?: number | null;
  discountAmount?: string | number | null;
}

/** Prix avant toute remise. */
export const priceBeforeOffer = (b: PricedBooking) =>
  round2(Number(b.totalPriceTTC) + Number(b.discountAmount || 0));

/** Offre déjà appliquée à une réservation. */
export function appliedOffer(b: Pick<PricedBooking, 'discountPercentage' | 'discountAmount'>): Offer | null {
  if (b.discountPercentage) return { type: 'loyalty', value: b.discountPercentage };
  const amount = Number(b.discountAmount || 0);
  return amount > 0 ? { type: 'welcome', value: amount } : null;
}

/**
 * Prix d'une réservation avec l'offre choisie (ou sans remise si `offer` est null). On repart
 * toujours du prix d'origine : deux remises ne se cumulent jamais. La part de TVA du prix est
 * conservée (elle mêle 10 % sur le transport et 20 % sur les péages).
 */
export function priceWithOffer(b: PricedBooking, offer: Offer | null) {
  const before = priceBeforeOffer(b);
  const discount = !offer ? 0 : round2(offer.type === 'welcome' ? offer.value : (before * offer.value) / 100);
  const ttc = round2(before - discount);

  const currentTTC = Number(b.totalPriceTTC);
  const currentHT = Number(b.totalPriceHT);
  const htShare = currentTTC > 0 && currentHT > 0 ? currentHT / currentTTC : 1 / 1.1;
  const ht = round2(ttc * htShare);

  return { before, discount, ttc, ht, tva: round2(ttc - ht) };
}
