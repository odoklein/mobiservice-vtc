import type { Booking } from '@/lib/db/schema';
import { DRIVER_RECIPIENTS } from '@/lib/constants';
import { FROM_EMAIL, sendEmailOrThrow } from '@/lib/email/resend';
import {
  describeReturn,
  driverKm,
  forfaitLabel,
  passengerKm,
  paymentLabel,
  suggestForfait,
} from '@/lib/booking/trip-rules';
import { getPricingConfig } from '@/lib/services/pricing-service';

// Échappe le texte saisi par le client avant insertion dans l'e-mail HTML du chauffeur
const esc = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Prévient MobiService VTC d'une demande, deux fois :
 *  - dès qu'elle est envoyée, avant que le client saisisse son code à 6 chiffres ;
 *  - quand le code est saisi : l'adresse e-mail du client est alors vérifiée.
 */
export async function sendDriverNotification(booking: Booking): Promise<void> {
  const isForfaitRequest = booking.serviceType === 'hourly';
  const isRoundTrip = booking.tripType === 'round-trip';
  const confirmed = booking.otpVerified;
  const row = (label: string, value: string) =>
    `<p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>${label} :</strong> ${value}</p>`;
  const retour = describeReturn(booking);
  const kmClient = passengerKm(booking);
  const kmTotal = driverKm(booking);
  const suggestion = isForfaitRequest ? suggestForfait((await getPricingConfig()).forfaits, kmTotal) : null;
  const title = isForfaitRequest ? 'Demande de forfait' : 'Demande de devis';

  await sendEmailOrThrow({
    from: FROM_EMAIL,
    to: DRIVER_RECIPIENTS,
    replyTo: booking.guestEmail || undefined,
    subject: confirmed
      ? `E-mail confirmé : ${title.toLowerCase()} #${booking.id} - ${booking.guestName}`
      : `Nouvelle ${title.toLowerCase()} #${booking.id} - ${booking.guestName}`,
    html: `<!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body>
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff;">
        <div style="background: #0A0A0A; padding: 32px; text-align: center;">
          <h1 style="color: #5CD85A; margin: 0; font-size: 28px;">MobiService VTC</h1>
          <p style="color: #ffffff; margin: 8px 0 0 0; font-size: 16px;">${confirmed ? 'E-mail du client confirmé' : `Nouvelle ${title.toLowerCase()}`}</p>
        </div>
        <div style="padding: 32px;">
          <p style="font-size: 18px; font-weight: bold; color: #0A0A0A; margin: 0 0 24px 0;">
            📄 ${title} #${booking.id}
          </p>
          
          <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 0 0 12px 0; font-weight: bold; font-size: 14px;">👤 Client</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Nom :</strong> ${esc(booking.guestName)}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Email :</strong> ${esc(booking.guestEmail)}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Téléphone :</strong> ${esc(booking.guestPhone)}</p>
          </div>

          <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 0 0 12px 0; font-weight: bold; font-size: 14px;">📍 Trajet</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Date :</strong> ${booking.pickupDate ? new Date(booking.pickupDate).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Europe/Paris' }) : ''}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Heure :</strong> ${booking.pickupTime}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Départ :</strong> ${esc(booking.pickupAddress)}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Arrivée :</strong> ${esc(booking.dropoffAddress)}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Type :</strong> ${isForfaitRequest ? 'Trajet forfaitaire, ' : ''}${isRoundTrip ? 'Aller-Retour (A/R)' : 'Aller Simple (A/S)'}</p>
            ${retour ? row('Retour', retour) : ''}
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Passagers :</strong> ${booking.passengers}</p>
            <p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Bagages :</strong> ${booking.luggage}</p>
            ${kmClient ? row('Distance client', `${kmClient} km${isRoundTrip ? ' (aller + retour)' : ''}`) : ''}
            ${kmTotal ? row('Distance totale chauffeur', `${kmTotal} km (approche et retour dépôt compris)`) : ''}
            ${booking.duration ? `<p style="margin: 4px 0; font-size: 14px; color: #333;"><strong>Durée estimée :</strong> ~${booking.duration} min</p>` : ''}
          </div>

          <div style="background: #e8f8e7; padding: 20px; border-radius: 8px; margin: 24px 0; text-align: center;">
            <p style="margin: 0 0 8px 0; font-weight: bold; font-size: 16px;">💰 ${isForfaitRequest ? 'Forfait à fixer' : 'Estimation'}</p>
            <p style="margin: 0; font-size: 24px; font-weight: bold; color: #0A0A0A;">${isForfaitRequest ? 'Prix à fixer' : `${booking.totalPriceTTC}€ TTC`}</p>
            ${suggestion ? `<p style="margin: 8px 0 0 0; font-size: 13px; color: #333;">Forfait suggéré d'après le kilométrage : ${forfaitLabel(suggestion.hours, suggestion.maxKm)}</p>` : ''}
            ${isForfaitRequest ? `<p style="margin: 8px 0 0 0; font-size: 13px; color: #333;">Fixez le forfait depuis la fiche de la réservation : le client recevra alors son prix.</p>` : ''}
            ${booking.rateType ? `<p style="margin: 8px 0 0 0; font-size: 12px; color: #666;">${esc(booking.rateType)}</p>` : ''}
          </div>

          <div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin: 24px 0; border-left: 4px solid #ffc107;">
            <p style="margin: 0; font-size: 14px; color: #856404;">
              <strong>⚠️ Statut :</strong> ${isForfaitRequest ? 'En attente de votre prix' : booking.status === 'quote_sent' ? 'Devis envoyé' : booking.status}
            </p>
            <p style="margin: 8px 0 0 0; font-size: 14px; color: #856404;">
              <strong>E-mail du client :</strong> ${confirmed ? 'confirmé avec le code à 6 chiffres' : "pas encore confirmé (code à 6 chiffres non saisi). Vous pouvez quand même accepter la demande, après avoir appelé le client."}
            </p>
            <p style="margin: 8px 0 0 0; font-size: 14px; color: #856404;">
              <strong>💳 Règlement choisi :</strong> ${paymentLabel(booking.paymentMethod)}
            </p>
          </div>

          ${booking.notes ? `
          <div style="background: #f0f0f0; padding: 15px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 0 0 8px 0; font-weight: bold; font-size: 14px;">📝 Notes</p>
            <p style="margin: 0; font-size: 14px; color: #333; white-space: pre-line;">${esc(booking.notes)}</p>
          </div>
          ` : ''}

          <div style="text-align: center; margin: 32px 0;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/admin/bookings/${booking.id}" 
               style="display: inline-block; background: #00FF88; color: #0A0A0A; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">
              Voir la réservation
            </a>
          </div>
        </div>
        <div style="padding: 24px; text-align: center; border-top: 1px solid #e6ebf1; background: #f9f9f9;">
          <p style="color: #999; font-size: 12px; margin: 0;">MobiService VTC - Transport premium en Haute-Savoie</p>
        </div>
      </div>
      </body>
      </html>
    `,
  });
}
