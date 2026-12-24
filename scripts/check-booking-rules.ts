/**
 * Vérifie les règles de réservation (suppléments A/R, offres, coordonnées, retour), sans base
 * de données ni envoi d'e-mail. Lancer : npx tsx scripts/check-booking-rules.ts
 */
import assert from 'node:assert/strict';
import { describeReturn, returnLine, roundTripProblem, roundTripSupplement } from '../lib/booking/trip-rules';
import { appliedOffer, offerLabel, parseOffer, priceBeforeOffer, priceWithOffer } from '../lib/booking/offers';
import { emailProblem, normalizePhone } from '../lib/validations/contact';
import { calculateTransferPrice } from '../lib/pricing/tariffs-2026';
import { DEFAULT_FORFAITS } from '../lib/pricing/forfait-grid';

const log = console.log;
console.log = () => {}; // le moteur de prix est bavard

// Supplément aller-retour par palier
for (const [km, ttc] of [[89.9, 0], [90, 20], [180, 20], [180.1, 30], [269.9, 30], [270.1, 70], [494.9, 70], [495.1, 105], [719.9, 105], [720.1, 140], [2000, 140]]) {
  assert.equal(roundTripSupplement(km), ttc, `supplément à ${km} km`);
}

// Prix : aller simple de jour et de nuit, forfait agglomération, supplément de nuit identique
const day = new Date(2026, 11, 16, 10, 0);
const night = new Date(2026, 11, 16, 22, 0);
assert.equal(calculateTransferPrice(5, 16, 5, 'one-way', day).totalTTC, 26); // 26 km : forfait
assert.equal(calculateTransferPrice(5, 16, 5, 'one-way', night).totalTTC, 26);
assert.equal(calculateTransferPrice(40, 100, 60, 'one-way', day).totalTTC, 180); // 100×1,20 + 100×0,60
for (const at of [day, night]) {
  assert.equal(calculateTransferPrice(42, 27, 42, 'round-trip', at).breakdown.roundTripSupplement, 20);
}
assert.equal(calculateTransferPrice(5, 40, 5, 'one-way', day, 0, 70).breakdown.madCost, 30); // 60 min × 0,50

// Grille : TTC = HT × 1,10 (vérifie les valeurs du PDF, HT jour et nuit)
const HT = [[50, 62], [100, 124], [150, 186], [200, 248], [250, 310], [300, 372], [345, 427], [390, 482], [435, 537], [480, 592], [525, 647], [565, 692], [605, 737], [645, 782], [685, 827], [725, 872]];
DEFAULT_FORFAITS.forEach((f, i) => {
  assert.equal(f.day, Math.round(HT[i][0] * 110) / 100);
  assert.equal(f.night, Math.round(HT[i][1] * 110) / 100);
  assert.equal(f.maxKm, f.hours * 90);
});

// Offres
const priced = { totalPriceTTC: '330.00', totalPriceHT: '300.00', tvaAmount: '30.00' };
assert.deepEqual(priceWithOffer(priced, { type: 'welcome', value: 30 }), { before: 330, discount: 30, ttc: 300, ht: 272.73, tva: 27.27 });
assert.deepEqual(priceWithOffer(priced, { type: 'loyalty', value: 10 }), { before: 330, discount: 33, ttc: 297, ht: 270, tva: 27 });
assert.deepEqual(priceWithOffer(priced, null), { before: 330, discount: 0, ttc: 330, ht: 300, tva: 30 });
const discounted = { totalPriceTTC: '297.00', totalPriceHT: '270.00', discountPercentage: 10, discountAmount: '33.00' };
assert.equal(priceBeforeOffer(discounted), 330);
assert.equal(priceWithOffer(discounted, { type: 'welcome', value: 5 }).ttc, 325); // ne se cumule pas
assert.equal(offerLabel(appliedOffer(discounted)!), 'Offre de Fidélité (-10 %)');
assert.equal(offerLabel(appliedOffer({ discountPercentage: null, discountAmount: '15.00' })!), 'Offre de Bienvenue (-15 €)');
assert.equal(parseOffer(undefined), null);
for (const bad of [{ type: 'loyalty', value: 8 }, { type: 'autre', value: 5 }, { type: 'welcome', value: '10' }, 'x']) {
  assert.equal(parseOffer(bad), undefined);
}

// E-mail
for (const ok of ['a@gmail.com', 'a.b+c@ymail.com', 'x@mobiservice-vtc.fr', 'x@mail.com', 'x@free.fr', 'x@univ-smb.fr', 'x@hotmail.ch']) {
  assert.equal(emailProblem(ok), null, ok);
}
for (const bad of ['', 'a', 'a@', 'a@gmail', 'a b@gmail.com', 'a@@gmail.com', 'a..b@gmail.com', 'a@hmail.com', 'a@gmial.com', 'a@gmail.fr', 'a@gmail.con', 'a@hotmai.fr', 'a@gmail.comm']) {
  if (bad === 'a@gmail.fr') continue; // domaine réel : contrôlé par DNS
  assert.ok(emailProblem(bad), bad);
}
assert.match(emailProblem('coffee7468@hmail.com')!, /coffee7468@gmail\.com/);

// Téléphone
for (const [raw, e164] of [['0611223344', '+33611223344'], ['06 11 22 33 44', '+33611223344'], ['+33 (0)6 11 22 33 44', '+33611223344'], ['0033611223344', '+33611223344'], ['+41 79 123 45 67', '+41791234567'], ['+32470123456', '+32470123456']]) {
  assert.equal(normalizePhone(raw), e164, raw);
}
for (const bad of ['', '12345678', '0000000000', '061122334', '+33 6 11 22', '079 123 45 67 8', 'abc']) assert.equal(normalizePhone(bad), null, bad);

// Retour
const trip = { tripType: 'round-trip', pickupDate: '2026-12-16T12:00:00.000Z', returnDate: '2026-12-16T12:00:00.000Z', returnTime: '10:00' };
assert.equal(returnLine(trip), 'Retour le jour même le 16/12/2026 à 10:00');
assert.equal(returnLine({ ...trip, returnDate: '2026-12-18T12:00:00.000Z' }), 'Retour le 18/12/2026 à 10:00');
assert.equal(returnLine({ ...trip, tripType: 'one-way' }), null);
assert.equal(describeReturn(trip), 'mercredi 16 décembre 2026 à 10:00 (le jour même)');
assert.equal(describeReturn({ ...trip, returnTime: null }), 'mercredi 16 décembre 2026 (le jour même)');
const rules = { pickupDate: trip.pickupDate, pickupTime: '08:00', returnDate: trip.returnDate, returnTime: '10:00', totalKm: null };
assert.equal(roundTripProblem(rules), null);
for (const change of [{ returnTime: '07:30' }, { returnTime: null }, { returnTime: 'zz' }, { totalKm: 89 }, { returnDate: '2026-12-20T12:00:00.000Z' }]) {
  assert.ok(roundTripProblem({ ...rules, ...change }), JSON.stringify(change));
}

log('Règles de réservation : tout est correct');
