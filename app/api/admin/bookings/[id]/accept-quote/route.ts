import { NextRequest, NextResponse } from 'next/server';
import { quoteUrl } from '@/lib/auth/quote-link';
import { db } from '@/lib/db';
import { bookings } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { DRIVER, CONTACT } from '@/lib/constants';
import { FROM_EMAIL, sendMail, EMAIL_ENABLED } from '@/lib/email/resend';
import { offerLabel, parseOffer, priceWithOffer } from '@/lib/booking/offers';
import { describeReturn, isAwaitingForfaitPrice, paymentLabel } from '@/lib/booking/trip-rules';

/**
 * POST /api/admin/bookings/[id]/accept-quote
 * 
 * Driver accepts a quote request, optionally with a commercial offer (see lib/booking/offers.ts).
 * This is the ONLY way to confirm a quote - the client cannot accept directly.
 * 
 * Body:
 * - offer?: { type: 'welcome' | 'loyalty', value: 5 | 10 | 15 | 20 | 25 | 30 }
 * - notes?: string (internal admin notes)
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const admin = await getAdminFromRequest();

    if (!admin) {
        return NextResponse.json({ message: 'Non autorisé' }, { status: 401 });
    }

    try {
        const { id } = await params;
        const bookingId = parseInt(id);

        if (isNaN(bookingId)) {
            return NextResponse.json({ message: 'ID invalide' }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const { notes } = body;
        const offer = parseOffer(body.offer);
        if (offer === undefined) {
            return NextResponse.json({ message: 'Offre commerciale invalide' }, { status: 400 });
        }

        // Fetch booking
        const [booking] = await db
            .select()
            .from(bookings)
            .where(eq(bookings.id, bookingId))
            .limit(1);

        if (!booking) {
            return NextResponse.json(
                { message: 'Réservation introuvable' },
                { status: 404 }
            );
        }

        // Check if booking can be accepted (must be in quote_pending or quote_sent status)
        // 'pending' / 'verified' : réservations saisies dans l'admin, qui doivent pouvoir être acceptées
        const acceptableStatuses = ['quote_pending', 'quote_sent', 'quote_modified', 'verified', 'pending'];
        if (!acceptableStatuses.includes(booking.status)) {
            return NextResponse.json(
                { message: `Cette demande ne peut pas être acceptée. Statut actuel: ${booking.status}` },
                { status: 400 }
            );
        }

        if (isAwaitingForfaitPrice(booking)) {
            return NextResponse.json({ message: "Fixez d'abord le prix du forfait" }, { status: 400 });
        }

        const now = new Date();
        // Offre choisie par MobiService VTC, ou aucune remise (une remise précédente est alors retirée)
        const { discount, ttc, ht, tva } = priceWithOffer(booking, offer);
        if (ttc <= 0) {
            return NextResponse.json({ message: 'La remise dépasse le prix de la course' }, { status: 400 });
        }
        const finalPriceTTC = ttc;
        const finalPriceHT = ht;
        const finalTVA = tva;

        // Update booking to confirmed
        const [updatedBooking] = await db
            .update(bookings)
            .set({
                status: 'confirmed',
                adminConfirmedBy: admin.adminId,
                adminConfirmedAt: now,
                confirmedAt: now,
                adminNotes: notes || booking.adminNotes,
                discountPercentage: offer?.type === 'loyalty' ? offer.value : null,
                discountAmount: offer ? discount.toFixed(2) : null,
                totalPriceTTC: finalPriceTTC.toFixed(2),
                totalPriceHT: finalPriceHT.toFixed(2),
                tvaAmount: finalTVA.toFixed(2),
                totalPrice: finalPriceTTC.toFixed(2), // Legacy field
                updatedAt: now,
            })
            .where(eq(bookings.id, bookingId))
            .returning();

        console.log(`[QUOTE ACCEPTED] Booking ${bookingId} accepted by admin ${admin.adminId}${offer ? ` with ${offerLabel(offer)}` : ''}`);

        // Send confirmation email to customer - THIS IS THE ONLY EMAIL SENT
        if (EMAIL_ENABLED && booking.guestEmail) {
            try {
                const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

                await sendMail({
                    from: FROM_EMAIL,
                    to: [booking.guestEmail],
                    subject: '✅ Réservation Confirmée - MobiService VTC',
                    html: `
                        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; border-radius: 24px; overflow: hidden; border: 1px solid #e2e8f0;">
                            <!-- Header with Price (Step 2 Style) -->
                            <div style="background: linear-gradient(135deg, #0A0A0A 0%, #1A1A1A 100%); padding: 40px 32px; text-align: left; position: relative;">
                                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                                    <div style="flex: 1;">
                                        <p style="color: rgba(255,255,255,0.5); font-size: 14px; font-weight: 500; margin: 0 0 8px 0;">Réservation Confirmée</p>
                                        <h2 style="color: #5CD85A; font-size: 48px; font-weight: 800; margin: 0; line-height: 1;">${finalPriceTTC.toFixed(2)}€</h2>
                                        <p style="color: rgba(255,255,255,0.4); font-size: 13px; margin: 8px 0 0 0;">TTC • TVA incluse</p>
                                    </div>
                                    <div style="background: ${booking.isNightRate ? 'rgba(99, 102, 241, 0.2)' : 'rgba(245, 158, 11, 0.2)'}; color: ${booking.isNightRate ? '#a5b4fc' : '#fcd34d'}; padding: 6px 12px; border-radius: 99px; font-size: 13px; font-weight: 600; border: 1px solid ${booking.isNightRate ? 'rgba(165, 180, 252, 0.3)' : 'rgba(252, 211, 77, 0.3)'};">
                                        ${booking.isNightRate ? '🌙 Tarif nuit' : '☀️ Tarif jour'}
                                    </div>
                                </div>
                            </div>
                            
                            <div style="padding: 32px; background: white;">
                                <!-- Route Visualization -->
                                <div style="position: relative; margin-bottom: 32px;">
                                    <div style="position: absolute; left: 15px; top: 20px; bottom: 20px; width: 2px; background: linear-gradient(to bottom, #5CD85A, #f87171);"></div>
                                    
                                    <div style="display: flex; align-items: flex-start; margin-bottom: 24px;">
                                        <div style="width: 32px; height: 32px; border-radius: 50%; background: #5CD85A; display: flex; align-items: center; justify-content: center; z-index: 1; flex-shrink: 0;">
                                            <div style="width: 8px; height: 8px; background: white; border-radius: 50%;"></div>
                                        </div>
                                        <div style="margin-left: 16px;">
                                            <p style="margin: 0; color: #64748b; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Départ</p>
                                            <p style="margin: 4px 0 0 0; color: #0f172a; font-size: 15px; font-weight: 500;">${booking.pickupAddress}</p>
                                        </div>
                                    </div>
                                    
                                    <div style="display: flex; align-items: flex-start;">
                                        <div style="width: 32px; height: 32px; border-radius: 50%; background: #f87171; display: flex; align-items: center; justify-content: center; z-index: 1; flex-shrink: 0;">
                                            <div style="width: 8px; height: 8px; background: white; border-radius: 50%;"></div>
                                        </div>
                                        <div style="margin-left: 16px;">
                                            <p style="margin: 0; color: #64748b; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Arrivée</p>
                                            <p style="margin: 4px 0 0 0; color: #0f172a; font-size: 15px; font-weight: 500;">${booking.dropoffAddress}</p>
                                        </div>
                                    </div>
                                </div>

                                <!-- Info Grid -->
                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 32px;">
                                    <div style="background: #f1f5f9; padding: 16px; border-radius: 16px; text-align: center;">
                                        <p style="margin: 0; color: #64748b; font-size: 11px; text-transform: uppercase;">Date</p>
                                        <p style="margin: 4px 0 0 0; color: #0f172a; font-size: 14px; font-weight: 700;">${booking.pickupDate ? new Date(booking.pickupDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : ''}</p>
                                    </div>
                                    <div style="background: #f1f5f9; padding: 16px; border-radius: 16px; text-align: center;">
                                        <p style="margin: 0; color: #64748b; font-size: 11px; text-transform: uppercase;">Heure</p>
                                        <p style="margin: 4px 0 0 0; color: #0f172a; font-size: 14px; font-weight: 700;">${booking.pickupTime}</p>
                                    </div>
                                </div>

                                <div style="background: #f1f5f9; padding: 16px; border-radius: 16px; margin-bottom: 32px; color: #0f172a; font-size: 14px;">
                                    <p style="margin: 0 0 6px 0;"><strong>Type :</strong> ${booking.serviceType === 'hourly' ? 'Trajet forfaitaire, ' : ''}${booking.tripType === 'round-trip' ? 'Aller-Retour (A/R)' : 'Aller Simple (A/S)'}</p>
                                    ${describeReturn(booking) ? `<p style="margin: 0 0 6px 0;"><strong>Retour :</strong> ${describeReturn(booking)}</p>` : ''}
                                    <p style="margin: 0;"><strong>Règlement :</strong> ${paymentLabel(booking.paymentMethod)}</p>
                                </div>

                                ${offer ? `
                                    <div style="background: #ecfdf5; border: 1px dashed #10b981; border-radius: 16px; padding: 16px; margin-bottom: 32px; text-align: center;">
                                        <p style="margin: 0; color: #065f46; font-size: 14px; font-weight: 600;">🎁 Offre commerciale : ${offerLabel(offer)}</p>
                                        <p style="margin: 4px 0 0 0; color: #047857; font-size: 12px;">Vous économisez ${discount.toFixed(2)}€ sur ce trajet.</p>
                                    </div>
                                ` : ''}

                                <!-- Chauffeur Card -->
                                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 20px; padding: 24px; margin-bottom: 32px;">
                                    <h3 style="margin: 0 0 16px 0; color: #0f172a; font-size: 16px; font-weight: 700;">Votre Chauffeur</h3>
                                    <div style="display: flex; align-items: center;">
                                        <div style="width: 48px; height: 48px; background: #5CD85A; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #0A0A0A; font-weight: bold; font-size: 20px;">
                                            ${DRIVER.name.charAt(0)}
                                        </div>
                                        <div style="margin-left: 16px;">
                                            <p style="margin: 0; color: #0f172a; font-size: 15px; font-weight: 600;">${DRIVER.name}</p>
                                            <p style="margin: 2px 0 0 0; color: #64748b; font-size: 13px;">Sera présent pour votre trajet</p>
                                        </div>
                                    </div>
                                    <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
                                        <p style="margin: 0; color: #64748b; font-size: 13px; line-height: 1.5;">Le chauffeur vous contactera avant le jour du trajet pour coordonner la prise en charge.</p>
                                        <a href="tel:${CONTACT.phone}" style="display: inline-block; margin-top: 12px; color: #0f172a; text-decoration: none; font-weight: 700; font-size: 14px; background: white; padding: 8px 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
                                            📞 Appeler : ${CONTACT.phone}
                                        </a>
                                    </div>
                                </div>

                                <!-- Action CTA -->
                                <div style="text-align: center;">
                                    <a href="${quoteUrl(appUrl, booking.id)}" style="display: block; background: #0f172a; color: white; padding: 18px; border-radius: 16px; text-decoration: none; font-weight: 700; font-size: 16px; margin-bottom: 24px;">
                                        Suivre ma réservation en temps réel
                                    </a>
                                    <p style="margin: 0; color: #64748b; font-size: 13px;">Paiement à bord auprès du chauffeur (Espèces ou CB)</p>
                                </div>
                            </div>
                            
                            <div style="padding: 24px; text-align: center; background: #f1f5f9; color: #94a3b8; font-size: 12px;">
                                <p style="margin: 0;">MobiService VTC — 74 Haute-Savoie</p>
                                <p style="margin: 4px 0 0 0;">Besoin d'aide ? Contactez-nous à <a href="mailto:${CONTACT.email}" style="color: #64748b;">${CONTACT.email}</a></p>
                            </div>
                        </div>
                    `,
                });
                console.log(`[EMAIL] Confirmation email sent to ${booking.guestEmail}`);
            } catch (emailError) {
                console.error('Error sending confirmation email:', emailError);
                // Don't fail the request if email fails
            }
        }

        return NextResponse.json({
            success: true,
            message: offer ? `Demande acceptée avec ${offerLabel(offer)}` : 'Demande acceptée',
            booking: updatedBooking,
            finalPrice: {
                totalPriceTTC: finalPriceTTC.toFixed(2),
                totalPriceHT: finalPriceHT.toFixed(2),
                tvaAmount: finalTVA.toFixed(2),
                discountAmount: discount.toFixed(2),
            },
        });
    } catch (error) {
        console.error('Error accepting quote:', error);
        return NextResponse.json(
            { message: 'Erreur serveur' },
            { status: 500 }
        );
    }
}
