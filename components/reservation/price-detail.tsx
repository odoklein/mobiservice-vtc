'use client';

import { useState, type ReactNode } from 'react';
import { IconCalculator, IconChevronDown, IconChevronUp, IconClock, IconLoader2, IconRoute } from '@tabler/icons-react';
import { TVA_RATE_MDA, TVA_RATE_TOLL, TVA_RATE_TRANSPORT } from '@/lib/pricing/tariffs-2026';

interface Estimation {
  distances: { ca_out: number; tp: number; ca_return: number; total: number; totalAR?: number };
  duration: number;
  totalDuration?: number;
  durations?: { ca_out: number; tp: number; ca_return: number; total: number };
  pricing: {
    totalTTC: number;
    totalHT: number;
    tva: number;
    isNightRate: boolean;
    rateType: string;
    dayName: string;
    tollInfo?: { detected: boolean; cost: number; details: string; totalIncluded: number };
    breakdown?: {
      costCA_out?: number;
      costTP?: number;
      costCA_return?: number;
      tollCost?: number;
      madCost?: number;
      isForfaitAgglomeration?: boolean;
      bracket?: string;
      pricePerKmCA?: number;
      pricePerKmTP?: number;
      rateOut?: string;
      rateReturn?: string;
      isMixedRate?: boolean;
      roundTripSupplement?: number;
      roundTripCapDiscount?: number;
    };
    mad?: { minutes: number; freeMinutes: number; chargeableMinutes: number; cost: number };
  };
  depot?: { address: string; coordinates: { lat: number; lng: number } };
}

/** Tarif unitaire au millième (les barèmes de l'admin se saisissent au millième, en HT). */
const round2 = (n: number) => Math.round(n * 100) / 100;
const formatEuro2 = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
const formatPercent = (rate: number) => `${Math.round(rate * 100)} %`;
const formatKm = (n: number) => `${n.toFixed(1).replace('.', ',')} km`;

/** Une ligne du devis, découpée en HT + TVA = TTC (debug). */
interface TvaLine {
  label: string;
  detail?: string;
  ht: number;
  rate: number;
  tva: number;
  ttc: number;
}

function tvaLine(label: string, ttc: number, rate: number, detail?: string): TvaLine {
  const ht = round2(ttc / (1 + rate));
  return { label, detail, ht, rate, tva: round2(ttc - ht), ttc: round2(ttc) };
}

/**
 * Reconstitue chaque coût du devis en HT / TVA / TTC.
 * Le moteur (lib/pricing/tariffs-2026.ts) calcule en TTC : transport à 10 %, péages et attente à 20 %.
 */
function buildTvaLines(quote: Estimation, direction: 'one-way' | 'round-trip'): TvaLine[] {
  const lines: TvaLine[] = [];
  const { pricing, distances } = quote;
  const b = pricing.breakdown ?? {};

  const toll = pricing.tollInfo?.totalIncluded ?? b.tollCost ?? 0;
  const mad = b.madCost ?? 0;
  const supplement = b.roundTripSupplement ?? 0;
  const capDiscount = b.roundTripCapDiscount ?? 0;
  const transportTTC = round2(pricing.totalTTC - toll - mad - supplement + capDiscount);
  const perKm = (ttc: number, km: number) =>
    km > 0 ? `${formatKm(km)} à ${formatEuro2(ttc / (1 + TVA_RATE_TRANSPORT) / km)} HT le km` : undefined;

  if (b.isForfaitAgglomeration) {
    lines.push(tvaLine('Forfait courte distance', transportTTC, TVA_RATE_TRANSPORT, `${formatKm(distances.total)} au total`));
  } else {
    const caOut = b.costCA_out ?? 0;
    const tp = b.costTP ?? 0;
    const caReturn = b.costCA_return ?? 0;
    const tpKm = direction === 'round-trip' ? distances.tp * 2 : distances.tp;
    lines.push(tvaLine('Dépôt → prise en charge (CA)', caOut, TVA_RATE_TRANSPORT, perKm(caOut, distances.ca_out)));
    lines.push(tvaLine(direction === 'round-trip' ? 'Trajet client aller et retour (TP)' : 'Trajet client (TP)', tp, TVA_RATE_TRANSPORT, perKm(tp, tpKm)));
    lines.push(tvaLine('Retour au dépôt (CA)', caReturn, TVA_RATE_TRANSPORT, perKm(caReturn, distances.ca_return)));
    // Transport remonté au prix minimum de course (écart de quelques centimes = simple arrondi)
    const minimumAdjustment = round2(transportTTC - (caOut + tp + caReturn));
    if (minimumAdjustment > 0.02) {
      lines.push(tvaLine('Complément prix minimum de course', minimumAdjustment, TVA_RATE_TRANSPORT));
    }
  }
  if (supplement > 0) {
    lines.push(tvaLine('Supplément aller-retour', supplement, TVA_RATE_TRANSPORT));
  }
  if (capDiscount > 0) {
    lines.push(tvaLine('Plafond : deux allers simples', -capDiscount, TVA_RATE_TRANSPORT));
  }
  if (toll > 0) {
    lines.push(tvaLine("Péages d'autoroute", toll, TVA_RATE_TOLL, direction === 'round-trip' ? 'aller et retour' : undefined));
  }
  if (mad > 0) {
    const minutes = pricing.mad?.chargeableMinutes;
    lines.push(tvaLine("Temps d'attente", mad, TVA_RATE_MDA, minutes ? `${minutes} min facturées` : undefined));
  }
  return lines;
}

/** Détail du calcul d'un devis. Réservé à l'administrateur connecté : l'API ne renvoie ce détail qu'à lui. */
export function PriceDetail({
  direction,
  quote,
  quoteLoading,
  quoteError,
  totalPrice,
  priceLabel,
}: {
  direction: 'one-way' | 'round-trip';
  quote: Estimation | null;
  quoteLoading: boolean;
  quoteError: string | null;
  totalPrice: number | null;
  priceLabel: string;
}) {
  const [expanded, setExpanded] = useState(true);

  const tvaLines = quote ? buildTvaLines(quote, direction) : null;
  const totals = tvaLines
    ? {
        ht: round2(tvaLines.reduce((sum, l) => sum + l.ht, 0)),
        tva: round2(tvaLines.reduce((sum, l) => sum + l.tva, 0)),
        ttc: round2(tvaLines.reduce((sum, l) => sum + l.ttc, 0)),
      }
    : null;
  const matchesPrice = totals !== null && totalPrice !== null && Math.abs(round2(totals.ttc - totalPrice)) <= 0.03;
  // Chaque ligne est arrondie : leur somme peut s'écarter d'un centime. On affiche alors le prix réel.
  const shown = matchesPrice && quote ? { ht: quote.pricing.totalHT, tva: quote.pricing.tva, ttc: totalPrice! } : totals;
  const isRoundTrip = direction === 'round-trip';

  const row = (label: ReactNode, value: ReactNode, strong = false) => (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold text-white' : 'text-white/70'}`}>
      <span>{label}</span>
      <span className="text-right whitespace-nowrap tabular-nums text-white">{value}</span>
    </div>
  );

  return (
    <div className="rounded-[28px] bg-white/[0.06] ring-1 ring-white/12 backdrop-blur-md text-white overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-white/5 border-b border-white/10 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4BC449]"
      >
        <span className="flex items-center gap-2.5 font-semibold text-sm">
          <span className="w-9 h-9 rounded-xl bg-[#4BC449]/15 flex items-center justify-center shrink-0">
            <IconCalculator size={16} className="text-[#4BC449]" />
          </span>
          <span>
            Détail du calcul
            <span className="block text-xs font-normal text-white/55">Visible par vous seul (administrateur connecté)</span>
          </span>
        </span>
        {expanded ? <IconChevronUp size={16} className="text-white/45" /> : <IconChevronDown size={16} className="text-white/45" />}
      </button>

      {expanded && (
        <div className="p-5 space-y-5 text-[15px] leading-relaxed">
          {quoteLoading ? (
            <div className="flex items-center gap-2 text-white/70">
              <IconLoader2 size={15} className="animate-spin shrink-0 text-[#4BC449]" />
              <span>Calcul du prix en cours…</span>
            </div>
          ) : quoteError ? (
            <div className="text-red-200 bg-red-500/10 border border-red-400/30 p-3 rounded-xl">{quoteError}</div>
          ) : !quote ? (
            <p className="text-white/55">
              Indiquez le départ, l&apos;arrivée, la date et l&apos;heure : le détail du prix s&apos;affichera ici.
            </p>
          ) : null}

          {quote && (
            <>
              {/* Le trajet */}
              <section className="space-y-1.5">
                <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                  <IconRoute size={15} className="text-[#4BC449]" /> Le trajet
                </h3>
                <p className="text-xs text-white/55">
                  Dépôt → prise en charge (CA) → trajet client (TP) → dépôt (CA).
                </p>
                {row('Dépôt → prise en charge (CA)', formatKm(quote.distances.ca_out))}
                {row(isRoundTrip ? 'Trajet client aller (TP)' : 'Trajet client (TP)', formatKm(quote.distances.tp))}
                {isRoundTrip && row('Trajet client retour (TP)', formatKm(quote.distances.tp))}
                {row('Retour au dépôt (CA)', formatKm(quote.distances.ca_return))}
                <div className="border-t border-white/10 pt-1.5">
                  {row(
                    isRoundTrip ? 'Distance totale (2 sens)' : 'Distance totale',
                    formatKm(isRoundTrip ? (quote.distances.totalAR ?? quote.distances.total) : quote.distances.total),
                    true
                  )}
                </div>
                {quote.duration > 0 &&
                  row(isRoundTrip ? 'Durée du trajet client (par sens)' : 'Durée du trajet client', `environ ${Math.round(quote.duration)} min`)}
              </section>

              {/* Tarif */}
              <section className="space-y-1.5">
                <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                  <IconClock size={15} className="text-[#4BC449]" /> Tarif appliqué
                </h3>
                <p className="text-white/70">
                  {quote.pricing.breakdown?.isMixedRate
                    ? quote.pricing.rateType
                    : quote.pricing.isNightRate
                      ? '🌙 Tarif de nuit (20h–7h), dimanche ou jour férié'
                      : '☀️ Tarif de jour (7h–20h, hors dimanche et jours fériés)'}
                </p>
              </section>

              {tvaLines && shown && (
                <>
                  {/* 1. Prix hors taxes */}
                  <section className="bg-white/[0.06] rounded-2xl p-4 space-y-2">
                    <h3 className="text-base font-semibold text-white">1. Prix hors taxes (HT)</h3>
                    {tvaLines.map((line) => (
                      <div key={line.label} className="flex justify-between gap-3">
                        <span className="text-white/70">
                          {line.label}
                          {line.detail && <span className="block text-xs text-white/45">{line.detail}</span>}
                        </span>
                        <span className="whitespace-nowrap tabular-nums">{formatEuro2(line.ht)}</span>
                      </div>
                    ))}
                    <div className="border-t border-white/15 pt-2">{row('Total hors taxes', formatEuro2(shown.ht), true)}</div>
                  </section>

                  {/* 2. TVA */}
                  <section className="bg-white/[0.06] rounded-2xl p-4 space-y-2">
                    <h3 className="text-base font-semibold text-white">2. TVA ajoutée</h3>
                    <p className="text-xs text-white/55">
                      TVA de 10 % sur le transport, 20 % sur les péages et le temps d&apos;attente.
                    </p>
                    {tvaLines.map((line) => (
                      <div key={line.label} className="flex justify-between gap-3">
                        <span className="text-white/70">
                          {line.label}
                          <span className="block text-xs text-white/45">
                            {formatPercent(line.rate)} de {formatEuro2(line.ht)}
                          </span>
                        </span>
                        <span className="whitespace-nowrap tabular-nums">{line.tva < 0 ? '− ' : '+ '}{formatEuro2(Math.abs(line.tva))}</span>
                      </div>
                    ))}
                    <div className="border-t border-white/15 pt-2">{row('Total TVA', formatEuro2(shown.tva), true)}</div>
                  </section>

                  {/* 3. Prix TTC */}
                  <section className="bg-[#4BC449]/12 border border-[#4BC449]/30 rounded-2xl p-4 space-y-2">
                    <h3 className="text-base font-semibold text-white">3. Prix toutes taxes comprises (TTC)</h3>
                    {tvaLines.map((line) => (
                      <div key={line.label} className="flex justify-between gap-3">
                        <span className="text-white/70">
                          {line.label}
                          <span className="block text-xs text-white/45">
                            {formatEuro2(line.ht)} + {formatEuro2(line.tva)} de TVA
                          </span>
                        </span>
                        <span className="whitespace-nowrap tabular-nums">{formatEuro2(line.ttc)}</span>
                      </div>
                    ))}
                    <div className="border-t border-[#4BC449]/30 pt-2 flex justify-between items-end gap-3">
                      <span>
                        <span className="block font-semibold text-white">Prix total</span>
                        <span className="block text-xs text-white/55">
                          {formatEuro2(shown.ht)} HT + {formatEuro2(shown.tva)} de TVA
                        </span>
                      </span>
                      <span className="text-2xl font-bold text-white whitespace-nowrap tabular-nums">{formatEuro2(shown.ttc)}</span>
                    </div>
                    {!matchesPrice && (
                      <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/30 p-2 rounded-lg">
                        Ce détail diffère du prix affiché ({priceLabel}). Merci de nous contacter pour vérification.
                      </p>
                    )}
                  </section>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
