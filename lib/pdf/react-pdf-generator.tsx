import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';
import type { Booking } from '@/lib/db/schema';
import { appliedOffer, offerLabel, priceBeforeOffer } from '@/lib/booking/offers';
import { describeReturn, isAwaitingForfaitPrice, passengerKm, paymentLabel, returnLine } from '@/lib/booking/trip-rules';

// Styles pour le PDF
const styles = StyleSheet.create({
  page: {
    padding: 26,
    fontSize: 10,
    fontFamily: 'Helvetica',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 9,
    paddingBottom: 10,
    borderBottomWidth: 3,
    borderBottomColor: '#00FF88',
  },
  headerLeft: {
    flexDirection: 'column',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#000000',
    marginBottom: 5,
  },
  documentNumber: {
    fontSize: 16,
    color: '#00FF88',
    fontWeight: 'bold',
  },
  companyInfo: {
    fontSize: 9,
    color: '#666666',
    textAlign: 'right',
    lineHeight: 1.35,
  },
  headerRight: {
    flexDirection: 'column',
    alignItems: 'flex-end',
  },
  companyName: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: '#000000',
    textAlign: 'right',
    marginTop: 6,
    marginBottom: 6,
  },
  legalBox: {
    borderWidth: 1,
    borderColor: '#000000',
    padding: 9,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legalColumn: {
    width: '48%',
    lineHeight: 1.35,
    fontSize: 9,
  },
  legalHeading: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
    marginBottom: 4,
  },
  infoSection: {
    backgroundColor: '#f9f9f9',
    padding: 9,
    borderRadius: 8,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoColumn: {
    width: '48%',
  },
  infoLine: {
    marginBottom: 5,
    fontSize: 10,
  },
  infoLabel: {
    fontWeight: 'bold',
    color: '#000000',
  },
  clientSection: {
    backgroundColor: '#f0f9ff',
    padding: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#00FF88',
    marginBottom: 9,
    borderRadius: 4,
  },
  billingAddress: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 10,
    marginBottom: 2,
    fontSize: 10,
  },
  billingAddressLine: {
    flexGrow: 1,
    borderBottomWidth: 1,
    borderBottomColor: '#999999',
    borderBottomStyle: 'dotted',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#000000',
  },
  table: {
    marginBottom: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#000000',
    padding: 9,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
    padding: 9,
  },
  tableCol1: { width: '50%' },
  tableCol2: { width: '15%', textAlign: 'right' },
  tableCol3: { width: '17.5%', textAlign: 'right' },
  tableCol4: { width: '17.5%', textAlign: 'right' },
  itemDescription: {
    fontWeight: 'bold',
    marginBottom: 5,
    fontSize: 11,
  },
  itemDetails: {
    fontSize: 9,
    color: '#666666',
    lineHeight: 1.4,
  },
  totalsSection: {
    marginLeft: 'auto',
    width: '50%',
    marginTop: 4,
  },
  totalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
  },
  totalFinal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#000000',
    color: '#ffffff',
    padding: 9,
    borderRadius: 8,
    marginTop: 6,
    fontSize: 18,
    fontWeight: 'bold',
  },
  totalAmount: {
    color: '#00FF88',
  },
  footer: {
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 2,
    borderTopColor: '#eeeeee',
    textAlign: 'center',
    fontSize: 9,
    color: '#999999',
  },
  validityBox: {
    backgroundColor: '#fff3cd',
    padding: 9,
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107',
    borderRadius: 4,
    marginTop: 10,
  },
  validityText: {
    fontSize: 10,
    color: '#856404',
    lineHeight: 1.6,
  },
  bankInfo: {
    backgroundColor: '#f0f0f0',
    padding: 9,
    borderLeftWidth: 4,
    borderLeftColor: '#00FF88',
    borderRadius: 8,
    marginTop: 10,
  },
});

interface PDFDocumentProps {
  type: 'facture' | 'devis' | 'bon' | 'bdr';
  booking: Booking;
  company: any;
  invoice: any;
}

export const InvoicePDF: React.FC<PDFDocumentProps> = ({ type, booking, company, invoice }) => {
  const isDevis = type === 'devis';
  const prefix = isDevis ? (invoice.quotePrefix || 'DEV') : (invoice.invoicePrefix || 'INV');
  const documentNumber = `${prefix}-${new Date().getFullYear()}-${booking.id.toString().padStart(6, '0')}`;
  const documentTitle = isDevis ? 'DEVIS' : type === 'bon' ? 'BON DE COMMANDE' : type === 'bdr' ? 'BON DE RÉSERVATION' : 'FACTURE';

  // Mentions réglementaires exigées sur les justificatifs de réservation préalable
  const isOrderForm = type === 'bon' || type === 'bdr';
  const returnLeg = describeReturn(booking);
  const km = passengerKm(booking);
  const offer = appliedOffer(booking);
  const awaitingPrice = isAwaitingForfaitPrice(booking);
  const money = (n: number) => (awaitingPrice ? 'À définir' : `${n.toFixed(2)}€`);
  const reservedAt = new Date(booking.createdAt).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Europe/Paris',
  });

  const totalHT = parseFloat(booking.totalPriceHT?.toString() || booking.basePrice?.toString() || '0');
  const tva = parseFloat(booking.tvaAmount?.toString() || '0');
  const totalTTC = parseFloat(booking.totalPriceTTC?.toString() || booking.totalPrice?.toString() || '0');

  const tvaApplicable = invoice.tvaApplicable !== false;
  const tvaRate = invoice.tvaRate ?? 10;

  const validityDate = new Date();
  if (isDevis) {
    validityDate.setDate(validityDate.getDate() + (invoice.quoteValidityDays || 30));
  }

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.title}>{documentTitle}</Text>
            <Text style={styles.documentNumber}>{documentNumber}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.companyName}>{company.legalName || company.name}</Text>
            <Text style={styles.companyInfo}>
              {company.address || '4 rue des artisans'}{'\n'}
              {company.postalCode || '74300'} {company.city || 'Cluses'}, France{'\n'}
              {company.phone && `Tél: ${company.phone}\n`}
              {company.email && `Email: ${company.email}\n`}
              {company.website && `Web: ${company.website}\n`}
              SIRET: {company.siret}{'\n'}
              TVA: {company.tva}{'\n'}
              N° VTC: {company.evtc}
            </Text>
          </View>
        </View>

        {isOrderForm && (
          <View style={styles.legalBox} wrap={false}>
            <View style={styles.legalColumn}>
              <Text style={styles.legalHeading}>SERVICE DE TRANSPORT AVEC CHAUFFEUR</Text>
              <Text style={styles.legalHeading}>JUSTIFICATION DE LA RÉSERVATION PRÉALABLE</Text>
              <Text>Article R3120-2 du code des transports - Arrêté du 6 août 2025</Text>
              <Text>Réservation effectuée le {reservedAt}</Text>
            </View>
            <View style={styles.legalColumn}>
              <Text style={styles.legalHeading}>Exploitant de véhicules de transport avec chauffeur</Text>
              <Text>{company.legalName || company.name}</Text>
              <Text>{company.address}, {company.postalCode} {company.city}</Text>
              <Text>N° d'inscription au registre VTC : {company.evtc}</Text>
              <Text>Tél : {company.phone}</Text>
            </View>
          </View>
        )}

        {/* Info Section */}
        <View style={styles.infoSection}>
          <View style={styles.infoColumn}>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Date d'émission: </Text>
              {new Date().toLocaleDateString('fr-FR')}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Trajet Aller (planifié): </Text>
              {new Date(booking.pickupDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })} à {booking.pickupTime}
            </Text>
            {returnLeg && (
              <Text style={styles.infoLine}>
                <Text style={styles.infoLabel}>Trajet Retour (planifié): </Text>
                {returnLeg}
              </Text>
            )}
            {isDevis && (
              <Text style={styles.infoLine}>
                <Text style={styles.infoLabel}>Validité: </Text>
                {invoice.quoteValidityDays || 30} jours
              </Text>
            )}
          </View>
          <View style={styles.infoColumn}>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Type de service: </Text>
              {booking.serviceType === 'hourly' ? 'Trajet forfaitaire' : booking.serviceType === 'airport' ? 'Aéroport' : 'Transfert'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Type de trajet: </Text>
              {booking.tripType === 'round-trip' ? 'Aller-Retour (A/R)' : 'Aller Simple (A/S)'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Tarif appliqué: </Text>
              {booking.forfaitName || booking.rateType || 'Standard'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Règlement: </Text>
              {paymentLabel(booking.paymentMethod)}
            </Text>
          </View>
        </View>

        {/* Client Section */}
        <View style={styles.clientSection}>
          <Text style={styles.sectionTitle}>{isDevis ? 'Client:' : 'Facturation à:'}</Text>
          <Text style={{ fontSize: 10, lineHeight: 1.4 }}>
            <Text style={{ fontWeight: 'bold' }}>{booking.guestName || 'Client'}</Text>{'\n'}
            {booking.guestEmail}{'\n'}
            {booking.guestPhone}
          </Text>
          {/* Ligne à remplir à la main sur le document imprimé, au moment du règlement */}
          {!isDevis && (
            <View style={styles.billingAddress}>
              <Text style={{ fontWeight: 'bold' }}>Adresse de facturation : </Text>
              <View style={styles.billingAddressLine} />
            </View>
          )}
        </View>

        {/* Table */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableCol1}>Description</Text>
            <Text style={styles.tableCol2}>Qté</Text>
            <Text style={styles.tableCol3}>Prix unit. HT</Text>
            <Text style={styles.tableCol4}>Montant HT</Text>
          </View>
          <View style={styles.tableRow}>
            <View style={styles.tableCol1}>
              <Text style={styles.itemDescription}>
                Service VTC {booking.serviceType === 'hourly' ? 'Trajet forfaitaire' : booking.serviceType === 'airport' ? 'Aéroport' : 'Transfert'} - {booking.tripType === 'round-trip' ? 'A/R' : 'A/S'}
              </Text>
              <Text style={styles.itemDetails}>
                Prise en charge le {new Date(booking.pickupDate).toLocaleDateString('fr-FR')} à {booking.pickupTime}{'\n'}
                {returnLeg ? `${returnLine(booking)}\n` : ''}
                De {booking.pickupAddress}{'\n'}
                à {booking.dropoffAddress}{'\n'}
                {booking.passengers} passagers | {booking.luggage} bagages
                {km ? `\nDistance: ${km} km${returnLeg ? ' (aller + retour)' : ''}` : ''}
              </Text>
            </View>
            <Text style={styles.tableCol2}>1</Text>
            <Text style={styles.tableCol3}>{money(totalHT)}</Text>
            <Text style={styles.tableCol4}>{money(totalHT)}</Text>
          </View>
        </View>

        {/* Totals */}
        <View style={styles.totalsSection} wrap={false}>
          {offer && (
            <>
              <View style={styles.totalLine}>
                <Text>Prix avant remise TTC</Text>
                <Text>{money(priceBeforeOffer(booking))}</Text>
              </View>
              <View style={styles.totalLine}>
                <Text>Offre commerciale : {offerLabel(offer)}</Text>
                <Text>-{money(Number(booking.discountAmount))}</Text>
              </View>
            </>
          )}
          {tvaApplicable && (
            <>
              <View style={styles.totalLine}>
                <Text>Sous-total HT</Text>
                <Text>{money(totalHT)}</Text>
              </View>
              <View style={styles.totalLine}>
                <Text>TVA ({tvaRate}%)</Text>
                <Text>{money(tva)}</Text>
              </View>
            </>
          )}
          <View style={styles.totalFinal}>
            <Text>Total TTC</Text>
            <Text style={styles.totalAmount}>{money(totalTTC)}</Text>
          </View>
        </View>

        {/* Validity Box for Devis */}
        {isDevis && (
          <View style={styles.validityBox}>
            <Text style={styles.validityText}>
              Conditions et validité:{'\n'}
              • Ce devis est valable {invoice.quoteValidityDays || 30} jours{'\n'}
              • Prix indiqué: {booking.rateType || 'Standard'}{'\n'}
              • En cas d'acceptation, une confirmation écrite sera requise
            </Text>
          </View>
        )}

        {/* Bank Info if available */}
        {(company.iban || company.bankDetails) && (
          <View style={styles.bankInfo}>
            <Text style={styles.sectionTitle}>Informations bancaires</Text>
            <Text style={{ fontSize: 10, lineHeight: 1.6 }}>
              {company.iban && `IBAN: ${company.iban}\n`}
              {company.bic && `BIC: ${company.bic}\n`}
              {company.bankDetails}
            </Text>
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer} wrap={false}>
          <Text style={{ fontWeight: 'bold', color: '#000000', marginBottom: 5 }}>
            {company.footerText || company.name || 'MobiService VTC'}
          </Text>
          <Text>Merci de votre confiance</Text>
          <Text style={{ marginTop: 6, fontSize: 8 }}>
            {tvaApplicable ? '' : `${invoice.tvaLegalMention || 'TVA non applicable, art. 293 B du CGI'}\n`}
            Document généré le {new Date().toLocaleDateString('fr-FR')}
          </Text>
        </View>
      </Page>
    </Document>
  );
};


