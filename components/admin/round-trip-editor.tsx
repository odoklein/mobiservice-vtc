'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AlertCircle, CheckCircle, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { roundTripRulesProblem, type RoundTripRules } from '@/lib/booking/trip-rules';

/** Valeurs en cours de saisie (texte). Le dernier palier n'a pas de limite de km. */
interface Draft {
  minKm: string;
  tiers: Array<{ id: number; upToKm: string; ttc: string }>;
  capAtTwoOneWays: boolean;
}

let nextId = 0;

const toDraft = (rules: RoundTripRules): Draft => ({
  minKm: String(rules.minKm),
  tiers: rules.tiers.map((t) => ({ id: nextId++, upToKm: t.upToKm === null ? '' : String(t.upToKm), ttc: String(t.ttc) })),
  capAtTwoOneWays: rules.capAtTwoOneWays,
});

// Un champ vide n'est pas « 0 » : il doit être signalé
const toNumber = (v: string) => (v.trim() ? Number(v.trim().replace(',', '.')) : NaN);

const toRules = (draft: Draft): RoundTripRules => ({
  minKm: toNumber(draft.minKm),
  tiers: draft.tiers.map((t, i) => ({
    upToKm: i === draft.tiers.length - 1 ? null : toNumber(t.upToKm),
    ttc: toNumber(t.ttc),
  })),
  capAtTwoOneWays: draft.capAtTwoOneWays,
});

const INPUT =
  'h-10 px-3 border border-gray-300 rounded-lg bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#5CD85A] focus:border-transparent';

export function RoundTripEditor() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setMessage(null);
    try {
      const response = await fetch('/api/admin/settings/round-trip');
      const data = await response.json();
      if (!data.success) throw new Error(data.message);
      setDraft(toDraft(data.rules));
      setDirty(false);
    } catch (error) {
      setMessage({ type: 'error', text: (error as Error).message || 'Impossible de charger les règles aller-retour' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const change = (next: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...next } : d));
    setDirty(true);
    setMessage(null);
  };

  const save = async () => {
    if (!draft) return;
    const rules = toRules(draft);
    const problem = roundTripRulesProblem(rules);
    if (problem) {
      setMessage({ type: 'error', text: problem });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/settings/round-trip', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rules),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message);
      setDraft(toDraft(data.rules));
      setDirty(false);
      setMessage({ type: 'success', text: 'Enregistré. Les nouveaux prix sont en ligne sous 30 secondes.' });
    } catch (error) {
      setMessage({ type: 'error', text: (error as Error).message || "Erreur lors de l'enregistrement" });
    } finally {
      setSaving(false);
    }
  };

  const notice = message && (
    <div
      role={message.type === 'error' ? 'alert' : 'status'}
      className={`p-4 rounded-lg flex items-start gap-3 ${
        message.type === 'success' ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
      }`}
    >
      {message.type === 'success' ? (
        <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
      )}
      <p className={`text-sm font-medium ${message.type === 'success' ? 'text-green-900' : 'text-red-900'}`}>{message.text}</p>
    </div>
  );

  if (!draft) {
    return (
      notice || (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
        </div>
      )
    );
  }

  const { tiers } = draft;
  const last = tiers.length - 1;
  const setTier = (index: number, value: Partial<Draft['tiers'][number]>) =>
    change({ tiers: tiers.map((t, i) => (i === index ? { ...t, ...value } : t)) });
  // Le nouveau palier se place juste avant le dernier, qui reste sans limite
  const addTier = () =>
    change({ tiers: [...tiers.slice(0, last), { id: nextId++, upToKm: '', ttc: '' }, tiers[last]] });
  const removeTier = (index: number) => change({ tiers: tiers.filter((_, i) => i !== index) });

  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-xl font-semibold text-[#0A0A0A]">Aller-retour</h3>
        <p className="text-sm text-gray-500 mt-1">
          Distance totale = dépôt → client, aller, retour, puis client → dépôt. Mêmes règles de jour et de nuit.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="rt-min" className="block text-sm font-semibold text-[#0A0A0A]">
          Distance minimum
        </label>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <input
            id="rt-min"
            type="text"
            inputMode="numeric"
            value={draft.minKm}
            onChange={(e) => change({ minKm: e.target.value })}
            className={`${INPUT} w-24`}
          />
          km au total
        </div>
        <p className="text-sm text-gray-500">En dessous, l&apos;aller-retour est refusé et aucun prix n&apos;est affiché.</p>
        {toNumber(draft.minKm) < 90 && (
          <p className="text-sm text-amber-700">
            Attention : sous 90 km, un aller-retour peut coûter beaucoup moins cher que deux allers simples.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-[#0A0A0A]">Suppléments par palier (TTC)</h4>
          <p className="text-sm text-gray-500 mt-1">Montant ajouté au prix de l&apos;aller-retour. Mettez 0 pour ne rien ajouter.</p>
        </div>
        <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
          {tiers.map((tier, i) => {
            const from = i === 0 ? draft.minKm : tiers[i - 1].upToKm;
            return (
              <li key={tier.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 text-sm text-gray-600">
                <div className="flex items-center gap-2 min-w-[15rem]">
                  {i === last ? (
                    <span className="h-10 flex items-center">
                      {last === 0 ? 'À partir de' : 'Au-delà de'} {from || '…'} km
                    </span>
                  ) : (
                    <>
                      <span>De {from || '…'} à</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Palier ${i + 1} : jusqu'à (km)`}
                        value={tier.upToKm}
                        onChange={(e) => setTier(i, { upToKm: e.target.value })}
                        className={`${INPUT} w-20`}
                      />
                      <span>km</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span aria-hidden>+</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Palier ${i + 1} : supplément TTC (€)`}
                    value={tier.ttc}
                    onChange={(e) => setTier(i, { ttc: e.target.value })}
                    className={`${INPUT} w-24`}
                  />
                  <span>€</span>
                </div>
                {i !== last && (
                  <Button
                    onClick={() => removeTier(i)}
                    disabled={saving}
                    size="sm"
                    variant="outline"
                    aria-label={`Supprimer le palier ${i + 1}`}
                    className="h-9 ml-auto text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <Button onClick={addTier} disabled={saving} size="sm" variant="outline" className="h-9">
          <Plus className="h-4 w-4 mr-1" />
          Ajouter un palier
        </Button>
      </div>

      <div className="flex items-start gap-4 border border-gray-200 rounded-lg p-4">
        <Switch
          id="rt-cap"
          checked={draft.capAtTwoOneWays}
          onCheckedChange={(checked) => change({ capAtTwoOneWays: checked })}
          disabled={saving}
          className="mt-0.5"
        />
        <label htmlFor="rt-cap" className="cursor-pointer">
          <span className="block text-sm font-semibold text-[#0A0A0A]">Jamais plus cher que deux allers simples</span>
          <span className="block text-sm text-gray-500 mt-1">
            Si l&apos;aller-retour dépasse le prix de deux allers simples, il est ramené à ce prix. Utile surtout quand la
            destination est proche du dépôt.
          </span>
        </label>
      </div>

      {notice}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={saving || !dirty} className="bg-[#5CD85A] hover:bg-[#4BC449] text-[#0A0A0A]">
          <Save className="h-4 w-4 mr-2" />
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        {dirty && !saving && (
          <>
            <Button onClick={load} variant="outline">
              Annuler
            </Button>
            <span className="text-sm text-amber-700">Modifications non enregistrées</span>
          </>
        )}
      </div>
    </div>
  );
}
