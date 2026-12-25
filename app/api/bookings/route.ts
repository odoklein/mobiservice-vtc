import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { db } from '@/lib/db';
import { bookings } from '@/lib/db/schema';
import { eq, desc } from 'drizzle-orm';
import { completeBookingSchema } from '@/lib/validations/booking';
import { recomputeBookingPrice, type ServerPrice } from '@/lib/pricing/booking-price';
import { domainAcceptsMail } from '@/lib/email/check-domain';
import { sendDriverNotification } from '@/lib/email/driver-notification';
import { EMAIL_ENABLED } from '@/lib/email/resend';
import { checkLeadTime, parisDateTime } from '@/lib/booking/ca-lead-time';
import { roundTripDistanceKm, roundTripProblem } from '@/lib/booking/trip-rules';
import { getRoundTripRules } from '@/lib/settings/round-trip-settings';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate the booking data
    const parsed = completeBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 });
    }
    const validatedData = parsed.data;

    // L'adresse doit pouvoir recevoir un e-mail : le code, le prix et la confirmation y sont envoyés
    if (!(await domainAcceptsMail(validatedData.guestEmail))) {
      return NextResponse.json(
        {
          success: false,
          error: `Aucun e-mail ne peut être reçu à l'adresse ${validatedData.guestEmail}. Vérifiez la partie après le @.`,
        },
        { status: 400 }
      );
    }

    // RÈGLE N°1: Le retour au dépôt est TOUJOURS inclus dans le calcul
    // Même pour un aller simple, le retour du véhicule est facturé
    // Ne pas modifier distanceReturn - il doit toujours être > 0

    // Recalculate the price server-side. It is the SAME calculation as the estimate shown to the
    // customer (lib/pricing/transfer-quote.ts: tolls, waiting time, day/night per leg, admin tariffs),
    // so the saved price equals the displayed price and cannot be tampered with.
    let serverCalculatedPrice: ServerPrice;
    try {
      serverCalculatedPrice = await recomputeBookingPrice(validatedData);
      const shown = validatedData.totalPriceTTC ?? validatedData.totalPrice;
      if (typeof shown === 'number' && Math.abs(shown - serverCalculatedPrice.totalPrice) > 0.01) {
        console.warn(
          `[BOOKING] Saved price ${serverCalculatedPrice.totalPrice}€ differs from the price displayed to the customer (${shown}€) — tariffs changed or inputs differ`
        );
      }
    } catch (priceError) {
      console.error('[BOOKING] Error recalculating price:', priceError);
      // Last resort (no coordinates and no measures): keep the client-provided price
      serverCalculatedPrice = {
        totalPrice: validatedData.totalPrice,
        totalPriceHT: validatedData.totalPriceHT || Math.round((validatedData.totalPrice / 1.10) * 100) / 100,
        tva: validatedData.tvaAmount || Math.round((validatedData.totalPrice - (validatedData.totalPriceHT || Math.round((validatedData.totalPrice / 1.10) * 100) / 100)) * 100) / 100,
        currency: 'EUR',
        isNightRate: validatedData.isNightRate || false,
        rateType: validatedData.rateType || '',
        isForfait: validatedData.isForfait || false,
        breakdown: validatedData.breakdown || {},
        source: 'browser-measures',
      };
    }
    // Distances measured server-side replace the browser's values
    const measured = serverCalculatedPrice.measures;

    // Trajet forfaitaire : une demande, MobiService VTC fixe le forfait et le prix ensuite
    const isForfaitRequest = validatedData.serviceType === 'hourly';
    const isRoundTrip = validatedData.tripType === 'round-trip';

    // Aller-retour : mêmes règles que la page de réservation (distance minimum réglée dans l'admin, retour J à J+3).
    // Un forfait aller-retour se fait le jour même, sans minimum de distance.
    if (isRoundTrip) {
      const ca = measured?.distanceCA ?? validatedData.distanceCA;
      const tp = measured?.distanceTP ?? validatedData.distanceTP;
      const problem = roundTripProblem({
        pickupDate: validatedData.pickupDate,
        pickupTime: validatedData.pickupTime,
        returnDate: isForfaitRequest ? validatedData.pickupDate : validatedData.returnDate,
        returnTime: validatedData.returnTime,
        totalKm: !isForfaitRequest && ca != null && tp != null ? roundTripDistanceKm(ca, tp) : null,
        minKm: (await getRoundTripRules()).minKm,
      });
      if (problem) {
        return NextResponse.json({ success: false, error: problem }, { status: 400 });
      }
    }

    // Retour : un forfait aller-retour se fait toujours le jour même
    const returnDate = !isRoundTrip
      ? null
      : new Date((isForfaitRequest ? validatedData.pickupDate : validatedData.returnDate) as string | Date);
    const returnTime = isRoundTrip ? validatedData.returnTime || null : null;

    // Délai minimum de réservation, vérifié côté serveur (selon la distance dépôt → prise en charge)
    const pickupAt = parisDateTime(validatedData.pickupDate as any, validatedData.pickupTime);
    const caKm = measured?.distanceCA ?? validatedData.distanceCA;
    if (pickupAt) {
      if (pickupAt.getTime() < Date.now()) {
        return NextResponse.json(
          { success: false, error: 'La date de prise en charge est déjà passée.' },
          { status: 400 }
        );
      }
      if (typeof caKm === 'number' && isFinite(caKm)) {
        const lead = checkLeadTime(pickupAt, caKm);
        if (!lead.ok) {
          const h = Math.floor(lead.leadTimeMinutes / 60);
          const min = lead.leadTimeMinutes % 60;
          return NextResponse.json(
            {
              success: false,
              error: `Cette prise en charge doit être réservée au moins ${h} h${min ? ` ${min}` : ''} à l'avance. Merci de choisir une heure plus tardive ou d'appeler le chauffeur.`,
            },
            { status: 400 }
          );
        }
      }
    }

    // Use server-calculated price (more secure - prevents price manipulation)
    const totalPriceTTC = serverCalculatedPrice.totalPrice;
    const totalPriceHT = serverCalculatedPrice.totalPriceHT;
    const tvaAmount = serverCalculatedPrice.tva;

    // Create booking in database with pending status
    const [booking] = await db
      .insert(bookings)
      .values({
        guestName: validatedData.guestName,
        guestEmail: validatedData.guestEmail,
        guestPhone: validatedData.guestPhone,
        pickupAddress: validatedData.pickupAddress,
        pickupLat: validatedData.pickupLat?.toString(),
        pickupLng: validatedData.pickupLng?.toString(),
        dropoffAddress: validatedData.dropoffAddress,
        dropoffLat: validatedData.dropoffLat?.toString(),
        dropoffLng: validatedData.dropoffLng?.toString(),
        pickupDate: validatedData.pickupDate,
        pickupTime: validatedData.pickupTime,
        returnDate,
        returnTime,
        passengers: validatedData.passengers,
        luggage: validatedData.luggage,
        serviceType: validatedData.serviceType,
        tripType: validatedData.tripType || 'one-way',

        // Trip metrics
        distance: (measured?.distanceTP ?? validatedData.distance)?.toString(),
        duration: measured?.duration ?? validatedData.duration,
        hours: null, // le forfait est choisi par MobiService VTC

        // 3-segment distances (CA/TP system)
        distanceCA: (measured?.distanceCA ?? validatedData.distanceCA)?.toString(),
        distanceTP: (measured?.distanceTP ?? validatedData.distanceTP)?.toString(),
        distanceReturn: (measured?.distanceReturn ?? validatedData.distanceReturn)?.toString(),

        // Pricing - 2025/2026 Tariff Grid (from server calculation)
        isNightRate: serverCalculatedPrice.isNightRate,
        rateType: serverCalculatedPrice.rateType,

        // Forfait info (from server calculation)
        isForfait: serverCalculatedPrice.isForfait || false,
        forfaitName: isForfaitRequest ? null : serverCalculatedPrice.breakdown?.forfaitName || validatedData.forfaitName,

        // Price breakdown (from server calculation)
        ...(!isForfaitRequest && {
          baseFare: serverCalculatedPrice.breakdown?.baseFare?.toString() || validatedData.baseFare?.toString(),
          distanceCharge: serverCalculatedPrice.breakdown?.distanceCharge?.toString() || validatedData.distanceCharge?.toString(),
          hourlyCharge: serverCalculatedPrice.breakdown?.hourlyCharge?.toString() || validatedData.hourlyCharge?.toString(),
          waitingCharge: serverCalculatedPrice.breakdown?.waitingCharge?.toString() || validatedData.waitingCharge?.toString(),
          forfaitDiscount: serverCalculatedPrice.breakdown?.forfaitDiscount?.toString() || validatedData.forfaitDiscount?.toString(),
        }),

        // Final prices (HT/TTC)
        totalPriceHT: totalPriceHT.toString(),
        totalPriceTTC: totalPriceTTC.toString(),
        tvaAmount: tvaAmount.toString(),
        tvaRate: '10.00',

        // Legacy fields (use server-calculated price)
        basePrice: totalPriceTTC.toString(),
        totalPrice: totalPriceTTC.toString(),

        // Full breakdown as JSON (from server calculation)
        priceBreakdown: serverCalculatedPrice.breakdown,

        notes: validatedData.notes,
        // Le site annonce un paiement à bord : on enregistre ce qui est envoyé (sinon « carte » par défaut)
        paymentMethod: validatedData.paymentMethod === 'card' ? 'stripe' : 'cash',
        // Forfait : en attente du prix ; sinon le devis part directement
        status: isForfaitRequest ? 'quote_pending' : 'quote_sent',
        paymentStatus: 'pending',
      })
      .returning();

    // MobiService VTC est prévenu tout de suite, puis à nouveau quand le client saisit son code (verify-otp)
    if (EMAIL_ENABLED) {
      try {
        await sendDriverNotification(booking);
      } catch (emailError) {
        // La demande est enregistrée : un e-mail en échec ne doit pas la faire échouer
        console.error('[BOOKING] Driver notification failed:', emailError);
      }
    }

    // Return booking ID - payment will be handled by separate endpoints
    return NextResponse.json({
      success: true,
      bookingId: booking.id,
      message: 'Booking created successfully',
    });
  } catch (error) {
    console.error('Booking creation error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create booking',
      },
      { status: 400 }
    );
  }
}

// Liste des réservations d'une adresse email : réservé à l'admin (sinon n'importe qui
// pouvait lire les noms, téléphones et adresses d'un client en tapant son email).
export async function GET(request: NextRequest) {
  const admin = await getAdminFromRequest();
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Non autorisé' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get('email');

    if (!email) {
      return NextResponse.json(
        { success: false, error: 'Email parameter required' },
        { status: 400 }
      );
    }

    // Fetch bookings for the email
    const userBookings = await db
      .select()
      .from(bookings)
      .where(eq(bookings.guestEmail, email))
      .orderBy(desc(bookings.createdAt));

    return NextResponse.json({
      success: true,
      bookings: userBookings,
    });
  } catch (error) {
    console.error('Fetch bookings error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch bookings',
      },
      { status: 500 }
    );
  }
}

