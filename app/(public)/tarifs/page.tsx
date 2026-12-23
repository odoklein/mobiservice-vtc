import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getPricingConfig } from '@/lib/services/pricing-service';
import { ArrowRight, MapPin, Info, CheckCircle2, Sun, Moon, Clock, FileText } from 'lucide-react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tarifs VTC 2026/2027 - MobiService',
  description: 'Grille tarifaire transparente pour vos trajets VTC en Haute-Savoie. Forfaits agglomération, tarifs au km, mise à disposition.',
};

// Les prix viennent de l'administration : la page suit toute modification de la grille
export const dynamic = 'force-dynamic';

const TVA_TRANSPORT = 1.1;

/** « 26,00 € », ou jusqu'à 3 décimales pour les tarifs HT au km (« 1,091 € »). */
const euro = (n: number, maxDecimals = 2) =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: maxDecimals })} €`;
/** Arrondi au centime du prix TTC, puis HT correspondant. */
const cents = (n: number) => Math.round(n * 100) / 100;
const ht = (ttc: number, maxDecimals = 2) => euro(cents(ttc) / TVA_TRANSPORT, maxDecimals);

const forfaitName = (hours: number) => {
  if (hours === 0.5) return '½ heure';
  return `${Math.floor(hours)}H${hours % 1 ? '30' : ''}`;
};

export default async function TarifsPage() {
  const { forfaits, forfaitAgglomeration: agglo, dayRates, nightRates, mdaRates, extraHour } = await getPricingConfig();

  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero */}
      <section className="bg-[#0A0A0A] py-20">
        <div className="container mx-auto px-6 md:px-12 lg:px-24 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 mb-6">
            <span className="text-sm font-medium text-[#5CD85A]">Tarif 2026/2027</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
            Des tarifs
            <span className="text-[#5CD85A]"> transparents</span>, sans surprise.
          </h1>
          <div className="text-xl text-white/70 max-w-3xl mx-auto mb-8 space-y-2">
            <p>
              Tous nos prix sont affichés clairement :
            </p>
            <p>
              Forfait agglomération, tarif minimum A/S
            </p>
            <p>
              Trajet hors agglomération, déplacement au km en A/S ou A/R
            </p>
            <p className="text-sm mt-4 italic opacity-80">
              Trajet forfaitaire hors agglomération (forfaits de 0h30 à 8h00 - calcul suivant un taux horaire jour ou nuit avec un kilométrage maximum, établi à l’avance... Déplacement conçu pour un A/R le même jour. Mise à disposition (MAD) automatique (mini {mdaRates.freeMinutes} min).
            </p>
          </div>
        </div>
      </section>

      {/* Depot Info */}
      <section className="py-6 bg-white border-b">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="flex items-center justify-center gap-3 text-gray-700">
            <MapPin className="h-5 w-5 text-[#5CD85A]" />
            <span className="font-medium">Point de départ et de retour :</span>
            <span className="text-[#0A0A0A] font-semibold">Suivant base de stationnement (dépôt VTC)</span>
          </div>
        </div>
      </section>

      {/* Rate Schedule */}
      <section className="py-12 bg-gray-50">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-4xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl p-6 border border-amber-200">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center">
                    <Sun className="h-6 w-6 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-[#0A0A0A]">Tarif Jour</h3>
                    <p className="text-sm text-gray-600">7h00 - 20h00 (sauf dim/JF)</p>
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-2xl p-6 border border-indigo-200">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
                    <Moon className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-[#0A0A0A]">Tarif Nuit</h3>
                    <p className="text-sm text-gray-600">20h00 - 7h00 + dim/JF (24/24)</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Forfait Agglomération */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-bold text-[#0A0A0A] mb-3">Forfait Agglomération</h2>
              <p className="text-gray-600 max-w-2xl mx-auto">
                Calcul au départ et retour de la base de stationnement du VTC - Le forfait Agglomération inclus jusqu&apos;à {agglo.thresholdKm} km en aller-retour.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-amber-50 rounded-2xl p-8 border border-amber-200 text-center">
                <Sun className="h-10 w-10 text-amber-500 mx-auto mb-4" />
                <div className="text-sm text-amber-700 font-medium mb-2">Tarif Jour</div>
                <div className="text-5xl font-bold text-[#0A0A0A] mb-1">{euro(agglo.day)}</div>
                <div className="text-gray-600 text-sm">TTC ({ht(agglo.day)} HT)</div>
              </div>
              <div className="bg-indigo-50 rounded-2xl p-8 border border-indigo-200 text-center">
                <Moon className="h-10 w-10 text-indigo-500 mx-auto mb-4" />
                <div className="text-sm text-indigo-700 font-medium mb-2">Tarif Nuit</div>
                <div className="text-5xl font-bold text-[#0A0A0A] mb-1">{euro(agglo.night)}</div>
                <div className="text-gray-600 text-sm">TTC ({ht(agglo.night)} HT)</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tarifs au km */}
      <section className="py-16 bg-gray-50">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-bold text-[#0A0A0A] mb-3">Tarifs Hors Agglomération</h2>
              <p className="text-gray-600 max-w-2xl mx-auto">
                Calcul au départ et retour de la base de stationnement du VTC - Le forfait Hors Agglomération est proposé au-delà de {agglo.thresholdKm} km en aller-retour, pour (A/S ou A/R)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Day Rates */}
              <div className="bg-white rounded-2xl p-6 border border-amber-200">
                <div className="flex items-center gap-3 mb-6">
                  <Sun className="h-8 w-8 text-amber-500" />
                  <h3 className="text-xl font-bold text-[#0A0A0A]">Tarif Jour</h3>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-4 bg-amber-50 rounded-xl">
                    <span className="font-medium">Tarif kilométrique</span>
                    <span className="text-2xl font-bold text-amber-700">{euro(cents(dayRates.tpRate))}/km TTC</span>
                  </div>
                  <div className="text-sm text-gray-500 text-center">
                    ({ht(dayRates.tpRate, 3)} HT)
                  </div>
                </div>
              </div>

              {/* Night Rates */}
              <div className="bg-white rounded-2xl p-6 border border-indigo-200">
                <div className="flex items-center gap-3 mb-6">
                  <Moon className="h-8 w-8 text-indigo-500" />
                  <h3 className="text-xl font-bold text-[#0A0A0A]">Tarif Nuit</h3>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-4 bg-indigo-50 rounded-xl">
                    <span className="font-medium">Tarif kilométrique</span>
                    <span className="text-2xl font-bold text-indigo-700">{euro(cents(nightRates.tpRate))}/km TTC</span>
                  </div>
                  <div className="text-sm text-gray-500 text-center">
                    ({ht(nightRates.tpRate, 3)} HT)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Forfaits Mise à Disposition */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-10">
              <div className="flex items-center justify-center gap-2 mb-4">
                <Clock className="h-8 w-8 text-[#5CD85A]" />
              </div>
              <h2 className="text-3xl font-bold text-[#0A0A0A] mb-3">Transfert forfaitaire avec (MAD) chauffeur</h2>
              <p className="text-gray-600">Chauffeur à disposition - A/R le même jour - Péage inclus</p>
              <p className="text-gray-600 mt-2">Sur demande : MobiService VTC fixe votre forfait selon la distance et vous communique le prix.</p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-gray-200 shadow-lg">
              <table className="w-full bg-white text-sm">
                <thead>
                  <tr className="bg-[#0A0A0A] text-white">
                    <th className="p-4 text-left font-semibold">Forfait</th>
                    <th className="p-4 text-center font-semibold">Km max</th>
                    <th className="p-4 text-center font-semibold bg-amber-600">
                      <div className="flex items-center justify-center gap-2">
                        <Sun className="h-4 w-4" />
                        Jour TTC
                      </div>
                    </th>
                    <th className="p-4 text-center font-semibold bg-indigo-600">
                      <div className="flex items-center justify-center gap-2">
                        <Moon className="h-4 w-4" />
                        Nuit TTC
                      </div>
                    </th>
                    <th className="p-4 text-center font-semibold">Taux horaire</th>
                  </tr>
                </thead>
                <tbody>
                  {forfaits.map((f, i) => (
                    <tr key={f.hours} className={`border-b hover:bg-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                      <td className="p-4 font-bold text-[#0A0A0A]">{forfaitName(f.hours)}</td>
                      <td className="p-4 text-center text-gray-600">{f.maxKm} km</td>
                      <td className="p-4 text-center">
                        <span className="font-bold text-amber-700 text-lg">{euro(f.day)}</span>
                      </td>
                      <td className="p-4 text-center">
                        <span className="font-bold text-indigo-700 text-lg">{euro(f.night)}</span>
                      </td>
                      <td className="p-4 text-center text-xs text-gray-500">
                        <span className="text-amber-600 font-medium">{euro(f.day / f.hours)}/H jour</span>
                        <br />
                        <span className="text-indigo-600 font-medium">{euro(f.night / f.hours)}/H nuit</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                <div className="flex items-start gap-3">
                  <Info className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-amber-800 font-medium">Heure supplémentaire (jour)</p>
                    <p className="text-amber-700 font-bold">{euro(extraHour.day)} TTC</p>
                    <p className="text-xs text-amber-600">Tarifée par tranche de 10 min entamée</p>
                  </div>
                </div>
              </div>
              <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-200">
                <div className="flex items-start gap-3">
                  <Info className="h-5 w-5 text-indigo-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-indigo-800 font-medium">Heure supplémentaire (nuit)</p>
                    <p className="text-indigo-700 font-bold">{euro(extraHour.night)} TTC</p>
                    <p className="text-xs text-indigo-600">Tarifée par tranche de 10 min entamée</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MDA Waiting */}
      <section className="py-12 bg-gray-50">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-8">
              <h3 className="text-2xl font-bold text-[#0A0A0A] mb-2">Temps d&apos;attente clientèle - {mdaRates.freeMinutes} min gratuites</h3>
              <p className="text-gray-600">Mise à Disposition (MAD) - Attente supplémentaire<br />Au-delà des {mdaRates.freeMinutes} min offertes, tarif à la minute</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-6 border border-amber-200 text-center">
                <Sun className="h-8 w-8 text-amber-500 mx-auto mb-3" />
                <div className="text-sm text-amber-700 font-medium mb-2">Jour</div>
                <div className="text-4xl font-bold text-[#0A0A0A]">{euro(cents(mdaRates.day))}/min</div>
                <div className="text-gray-500 text-sm mt-2">= {euro(cents(mdaRates.day) * 60)}/heure TTC</div>
              </div>
              <div className="bg-white rounded-2xl p-6 border border-indigo-200 text-center">
                <Moon className="h-8 w-8 text-indigo-500 mx-auto mb-3" />
                <div className="text-sm text-indigo-700 font-medium mb-2">Nuit</div>
                <div className="text-4xl font-bold text-[#0A0A0A]">{euro(cents(mdaRates.night))}/min</div>
                <div className="text-gray-500 text-sm mt-2">= {euro(cents(mdaRates.night) * 60)}/heure TTC</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Important Info */}
      <section className="py-12 bg-white">
        <div className="container mx-auto px-6 md:px-12 lg:px-24">
          <div className="max-w-4xl mx-auto">
            <Card className="border-0 shadow-lg">
              <CardContent className="p-8">
                <h3 className="text-xl font-bold text-[#0A0A0A] mb-6">Informations importantes</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">Tous les prix sont <strong>TTC</strong> (TVA 10% sur le trajet)</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">Péages <strong>inclus</strong> sur les prix estimés (TVA 20%)</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">Devis valable <strong>5 jours</strong></span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">MAD = Mise à disposition en sus (TVA 20%)</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">Départ et retour au point de base de stationnement (dépôt VTC)</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#5CD85A] flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">A/S = Aller Simple, A/R = Aller-Retour</span>
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap gap-4 justify-center">
                  <Link href="/cgv" className="inline-flex items-center gap-2 text-[#0A0A0A] hover:text-[#5CD85A] font-medium">
                    <FileText className="h-5 w-5" />
                    Voir les CGV
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-[#0A0A0A]">
        <div className="container mx-auto px-6 md:px-12 lg:px-24 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Obtenez une estimation instantanée
          </h2>
          <p className="text-white/70 text-lg mb-8">
            Notre calculateur vous donne le prix exact en quelques secondes
          </p>
          <Button asChild size="lg" className="bg-[#5CD85A] hover:bg-[#4BC449] text-[#0A0A0A] h-14 px-10 rounded-xl text-lg">
            <Link href="/reservation">
              Calculer mon trajet
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
