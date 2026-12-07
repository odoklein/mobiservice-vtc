'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Booking } from '@/lib/db/schema';
import { driverKm, forfaitLabel, isAwaitingForfaitPrice, suggestForfait } from '@/lib/booking/trip-rules';

interface Forfait {
    hours: number;
    maxKm: number;
    day: number;
    night: number;
}

/** Demande de trajet forfaitaire : MobiService VTC choisit le forfait et fixe le prix. */
export function ForfaitPriceCard({ booking, onSaved }: { booking: Booking; onSaved: () => void }) {
    const [forfaits, setForfaits] = useState<Forfait[]>([]);
    const [selected, setSelected] = useState<number | null>(null); // durée en heures
    const [price, setPrice] = useState('');
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState(false);

    const km = driverKm(booking);
    const awaiting = isAwaitingForfaitPrice(booking);
    const night = booking.isNightRate;
    const gridPrice = (f: Forfait) => (night ? f.night : f.day);
    const suggestion = suggestForfait(forfaits, km);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const response = await fetch(`/api/admin/bookings/${booking.id}/set-forfait`);
                const data = await response.json();
                if (!response.ok || !Array.isArray(data.forfaits)) throw new Error();
                if (cancelled) return;
                const grid: Forfait[] = data.forfaits;
                setForfaits(grid);
                // Forfait déjà fixé, sinon celui qui couvre le kilométrage
                const current = grid.find((f) => f.maxKm === booking.forfaitMaxKm);
                const initial = current ?? suggestForfait(grid, km);
                if (initial) {
                    setSelected(initial.hours);
                    setPrice(
                        !awaiting ? String(booking.totalPriceTTC) : String(night ? initial.night : initial.day)
                    );
                }
            } catch {
                if (!cancelled) setLoadError(true);
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [booking.id]);

    const forfait = forfaits.find((f) => f.hours === selected) ?? null;
    const priceTTC = Number(price.replace(',', '.'));
    const canSave = !!forfait && Number.isFinite(priceTTC) && priceTTC > 0 && !saving;

    const save = async () => {
        if (!forfait) return;
        if (!confirm(`Envoyer le prix de ${priceTTC.toFixed(2)} € au client (${booking.guestEmail}) ?`)) return;
        setSaving(true);
        try {
            const response = await fetch(`/api/admin/bookings/${booking.id}/set-forfait`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hours: forfait.hours, maxKm: forfait.maxKm, priceTTC }),
            });
            const data = await response.json();
            if (!response.ok || !data?.success) throw new Error(data?.message || "Erreur lors de l'enregistrement");
            alert(data.message);
            onSaved();
        } catch (error) {
            alert(error instanceof Error ? error.message : "Erreur lors de l'enregistrement");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card className="mb-6 border-2 border-[#5CD85A]">
            <CardContent className="p-4 md:p-6 space-y-4">
                <div>
                    <h2 className="text-lg md:text-xl font-bold text-gray-900">
                        {awaiting ? 'Fixer le forfait' : 'Corriger le forfait'}
                    </h2>
                    <p className="text-sm text-gray-600 mt-1">
                        Distance CA + trajet + CA : <strong>{km != null ? `${km} km` : 'non mesurée'}</strong>
                        {suggestion && <> · forfait suggéré : <strong>{forfaitLabel(suggestion.hours, suggestion.maxKm)}</strong></>}
                        {' '}· tarif {night ? 'nuit' : 'jour'}
                    </p>
                </div>

                {loadError ? (
                    <p className="text-sm text-red-600">Impossible de charger la grille des forfaits. Rechargez la page.</p>
                ) : (
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1">
                            <Label htmlFor="forfait-select" className="text-xs text-gray-500">Forfait</Label>
                            <select
                                id="forfait-select"
                                value={selected ?? ''}
                                onChange={(e) => {
                                    const next = forfaits.find((f) => f.hours === Number(e.target.value));
                                    setSelected(next?.hours ?? null);
                                    if (next) setPrice(String(gridPrice(next)));
                                }}
                                className="mt-1 h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm"
                            >
                                <option value="" disabled>Choisir un forfait</option>
                                {forfaits.map((f) => (
                                    <option key={f.hours} value={f.hours}>
                                        {forfaitLabel(f.hours, f.maxKm)} — {gridPrice(f)} € TTC
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="sm:w-40">
                            <Label htmlFor="forfait-price" className="text-xs text-gray-500">Prix TTC (€)</Label>
                            <Input
                                id="forfait-price"
                                inputMode="decimal"
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                className="mt-1 h-10"
                            />
                        </div>
                        <Button onClick={save} disabled={!canSave} className="h-10 bg-[#5CD85A] hover:bg-[#4BC449] text-black">
                            {saving ? 'Envoi...' : 'Envoyer le prix au client'}
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
