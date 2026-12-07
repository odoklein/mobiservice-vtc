import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { bookings } from '@/lib/db/schema';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { quoteUrl } from '@/lib/auth/quote-link';
import { describeReturn, forfaitLabel, paymentLabel } from '@/lib/booking/trip-rules';
import { getPricingConfig } from '@/lib/services/pricing-service';
import { FROM_EMAIL, sendEmailOrThrow, EMAIL_ENABLED } from '@/lib/email/resend';

const schema = z.object({
    hours: z.number().min(0.5).max(24),
    maxKm: z.number().int().min(1).max(5000),
    priceTTC: z.number().positive().max(100000),
});

// Tant que la course n'est pas confirmée, le prix peut être fixé ou corrigé
const PRICEABLE_STATUSES = ['quote_pending', 'quote_sent', 'quote_modified', 'verified', 'pending'];

const esc = (value: unknown): string =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

/** Grille des forfaits (tarifs jour et nuit saisis dans l'administration). */
export async function GET() {
    const admin = await getAdminFromRequest();
    if (!admin) {
        return NextResponse.json({ message: 'Non autorisé' }, { status: 401 });
    }
    const { forfaits } = await getPricingConfig();
    return NextResponse.json({ forfaits });
}

/**
 * POST /api/admin/bookings/[id]/set-forfait
 *
 * MobiService VTC choisit le forfait d'une demande de trajet forfaitaire et fixe son prix.
 * Le client reçoit alors le prix par e-mail.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const admin = await getAdminFromRequest();
    if (!admin) {
        return NextResponse.json({ message: 'Non autorisé' }, { status: 401 });
    }

    try {
        const bookingId = Number.parseInt((await params).id, 10);
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!Number.isFinite(bookingId) || !parsed.success) {
            return NextResponse.json({ message: 'Forfait ou prix invalide' }, { status: 400 });
        }
        const { hours, maxKm, priceTTC } = parsed.data;

        const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
        if (!booking) {
            return NextResponse.json({ message: 'Réservation introuvable' }, { status: 404 });
        }
        if (booking.serviceType !== 'hourly') {
            return NextResponse.json({ message: "Cette réservation n'est pas un trajet forfaitaire" }, { status: 400 });
        }
        if (!PRICEABLE_STATUSES.includes(booking.status)) {
            return NextResponse.json(
                { message: `Le prix ne peut plus être modifié. Statut actuel: ${booking.status}` },
                { status: 400 }
            );
        }

        const ttc = Math.round(priceTTC * 100) / 100;
        const ht = Math.round((ttc / 1.1) * 100) / 100; // TVA transport 10 %
        const tva = Math.round((ttc - ht) * 100) / 100;
        const name = forfaitLabel(hours, maxKm);

        const [updated] = await db
            .update(bookings)
            .set({
                status: 'quote_sent',
                isForfait: true,
                forfaitName: name,
                forfaitMaxKm: maxKm,
                // Colonne entière : les demi-heures sont conservées dans le détail du prix
                forfaitHours: Number.isInteger(hours) ? hours : null,
                priceBreakdown: { forfaitApplied: true, forfaitName: name, forfaitHours: hours, forfaitMaxKm: maxKm },
                totalPriceTTC: ttc.toFixed(2),
                totalPriceHT: ht.toFixed(2),
                tvaAmount: tva.toFixed(2),
                basePrice: ttc.toFixed(2),
                totalPrice: ttc.toFixed(2),
                discountPercentage: null,
                discountAmount: null,
                updatedAt: new Date(),
            })
            .where(eq(bookings.id, bookingId))
            .returning();

        let emailSent = false;
        if (EMAIL_ENABLED && booking.guestEmail) {
            try {
                const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
                const retour = describeReturn(booking);
                const date = new Date(booking.pickupDate).toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    timeZone: 'Europe/Paris',
                });
                const row = (label: string, value: string) =>
                    `<p style="margin: 4px 0;"><strong>${label} :</strong> ${value}</p>`;

                await sendEmailOrThrow({
                    from: FROM_EMAIL,
                    to: [booking.guestEmail],
                    subject: `Votre prix pour le trajet n°${booking.id} - MobiService VTC`,
                    html: `
                        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
                            <div style="background: #0A0A0A; padding: 32px; text-align: center;">
                                <h1 style="color: #5CD85A; margin: 0;">MobiService VTC</h1>
                                <p style="color: white; margin: 8px 0 0 0;">Votre forfait</p>
                            </div>
                            <div style="padding: 32px;">
                                <p>Bonjour <strong>${esc(booking.guestName)}</strong>,</p>
                                <p>Voici le prix de votre trajet forfaitaire.</p>
                                <div style="background: #e8f8e7; padding: 24px; border-radius: 12px; margin: 24px 0; text-align: center;">
                                    <p style="margin: 0 0 8px 0; font-weight: bold;">${name}</p>
                                    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #0A0A0A;">${ttc.toFixed(2)}€ TTC</p>
                                </div>
                                <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; margin: 24px 0;">
                                    ${row('N°', String(booking.id))}
                                    ${row('Date', date)}
                                    ${row('Heure', esc(booking.pickupTime))}
                                    ${row('Départ', esc(booking.pickupAddress))}
                                    ${row('Arrivée', esc(booking.dropoffAddress))}
                                    ${row('Type', booking.tripType === 'round-trip' ? 'Aller-Retour (A/R)' : 'Aller Simple (A/S)')}
                                    ${retour ? row('Retour', retour) : ''}
                                    ${row('Règlement', paymentLabel(booking.paymentMethod))}
                                </div>
                                <div style="text-align: center; margin: 32px 0;">
                                    <a href="${quoteUrl(appUrl, booking.id)}"
                                       style="display: inline-block; background: #5CD85A; color: #0A0A0A; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                                        Voir mon devis
                                    </a>
                                </div>
                                <p style="color: #666; font-size: 14px; text-align: center;">
                                    Votre réservation sera confirmée par un e-mail de MobiService VTC.
                                </p>
                            </div>
                        </div>
                    `,
                });
                emailSent = true;
            } catch (emailError) {
                console.error('[SET FORFAIT] Email error:', emailError);
            }
        }

        return NextResponse.json({
            success: true,
            emailSent,
            message: emailSent
                ? `Forfait enregistré, le prix a été envoyé à ${booking.guestEmail}`
                : "Forfait enregistré, mais l'e-mail au client n'a pas été envoyé",
            booking: updated,
        });
    } catch (error) {
        console.error('Error setting forfait price:', error);
        return NextResponse.json({ message: 'Erreur serveur' }, { status: 500 });
    }
}
