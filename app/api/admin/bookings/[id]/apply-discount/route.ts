import { NextRequest, NextResponse } from 'next/server';
import { quoteUrl } from '@/lib/auth/quote-link';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { db } from '@/lib/db';
import { bookings } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { FROM_EMAIL, sendMail, EMAIL_ENABLED } from '@/lib/email/resend';
import { offerLabel, offerValueLabel, parseOffer, priceWithOffer } from '@/lib/booking/offers';
import { isAwaitingForfaitPrice } from '@/lib/booking/trip-rules';

// POST /api/admin/bookings/[id]/apply-discount - Driver applies a discount
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const admin = await getAdminFromRequest();
    if (!admin) {
        return NextResponse.json({ success: false, error: 'Non autorisé' }, { status: 401 });
    }

    try {
        const { id } = await params;
        const bookingId = parseInt(id);
        const body = await request.json();

        if (isNaN(bookingId)) {
            return NextResponse.json(
                { success: false, error: 'Invalid booking ID' },
                { status: 400 }
            );
        }

        const offer = parseOffer(body.offer);
        if (!offer) {
            return NextResponse.json({ success: false, error: 'Offre commerciale invalide' }, { status: 400 });
        }

        // Fetch current booking
        const booking = await db.query.bookings.findFirst({
            where: eq(bookings.id, bookingId),
        });

        if (!booking) {
            return NextResponse.json(
                { success: false, error: 'Booking not found' },
                { status: 404 }
            );
        }

        if (isAwaitingForfaitPrice(booking)) {
            return NextResponse.json({ success: false, error: "Fixez d'abord le prix du forfait" }, { status: 400 });
        }

        const { before, discount, ttc, ht, tva } = priceWithOffer(booking, offer);

        // Update booking with discount
        await db
            .update(bookings)
            .set({
                discountPercentage: offer.type === 'loyalty' ? offer.value : null,
                discountAmount: discount.toFixed(2),
                totalPriceTTC: ttc.toFixed(2),
                totalPriceHT: ht.toFixed(2),
                tvaAmount: tva.toFixed(2),
                totalPrice: ttc.toFixed(2), // Legacy field
                status: 'quote_modified',
                updatedAt: new Date(),
            })
            .where(eq(bookings.id, bookingId));

        // Send email to customer with modified quote
        if (EMAIL_ENABLED && booking.guestEmail) {
            try {
                const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
                const quoteLink = quoteUrl(appUrl, bookingId);

                await sendMail({
                    from: FROM_EMAIL,
                    to: [booking.guestEmail],
                    subject: `${offerLabel(offer)} sur votre devis - MobiService VTC`,
                    html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
              <div style="background: #0A0A0A; padding: 32px; text-align: center;">
                <h1 style="color: #5CD85A; margin: 0;">MobiService VTC</h1>
                <p style="color: white; margin: 8px 0 0 0;">🎉 Offre Spéciale</p>
              </div>
              <div style="padding: 32px;">
                <div style="text-align: center; margin: 24px 0; padding: 24px; background: linear-gradient(135deg, #5CD85A 0%, #4BC449 100%); border-radius: 12px;">
                  <p style="font-size: 48px; margin: 0;">🎁</p>
                  <p style="font-size: 28px; font-weight: bold; color: #0A0A0A; margin: 8px 0 0 0;">${offerValueLabel(offer)}</p>
                  <p style="color: #0A0A0A; margin: 4px 0 0 0;">de remise sur votre devis !</p>
                </div>
                
                <p>Bonjour <strong>${booking.guestName}</strong>,</p>
                <p>Bonne nouvelle ! L'offre commerciale <strong>${offerLabel(offer)}</strong> a été appliquée à votre devis.</p>
                
                <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; margin: 24px 0;">
                  <p style="margin: 0 0 12px 0; font-weight: bold;">📋 Récapitulatif</p>
                  <p style="margin: 4px 0;"><strong>Trajet :</strong> ${booking.pickupAddress} → ${booking.dropoffAddress}</p>
                  <p style="margin: 4px 0;"><strong>Date :</strong> ${booking.pickupDate ? new Date(booking.pickupDate).toLocaleDateString('fr-FR') : ''}</p>
                </div>
                
                <div style="background: #fff; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center; border: 2px solid #e0e0e0;">
                  <p style="text-decoration: line-through; color: #999; margin: 0;">${before.toFixed(2)}€</p>
                  <p style="font-size: 36px; font-weight: bold; color: #5CD85A; margin: 8px 0;">${ttc.toFixed(2)}€ TTC</p>
                  <p style="color: #5CD85A; font-weight: bold; margin: 0;">Vous économisez ${discount.toFixed(2)}€</p>
                </div>

                <div style="text-align: center; margin: 32px 0;">
                  <a href="${quoteLink}" 
                     style="display: inline-block; background: #5CD85A; color: #0A0A0A; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 18px;">
                    Accepter cette offre
                  </a>
                </div>
                
                <p style="text-align: center; color: #666; font-size: 14px;">
                  Cette offre est valable pendant 5 jours.
                </p>
              </div>
              <div style="padding: 24px; text-align: center; border-top: 1px solid #e6ebf1;">
                <p style="color: #999; font-size: 12px; margin: 0;">MobiService VTC - Transport premium en Haute-Savoie</p>
              </div>
            </div>
          `,
                });
            } catch (emailError) {
                console.error('Error sending discount email:', emailError);
            }
        }

        return NextResponse.json({
            success: true,
            message: `${offerLabel(offer)} appliquée`,
            newPrice: {
                totalPriceTTC: ttc.toFixed(2),
                totalPriceHT: ht.toFixed(2),
                tvaAmount: tva.toFixed(2),
                discountAmount: discount.toFixed(2),
            },
        });
    } catch (error) {
        console.error('Error applying discount:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to apply discount' },
            { status: 500 }
        );
    }
}
