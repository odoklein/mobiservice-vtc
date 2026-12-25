import { NextResponse } from 'next/server';
import { getRoundTripRules } from '@/lib/settings/round-trip-settings';

export const dynamic = 'force-dynamic';

/**
 * GET /api/settings/round-trip
 * Distance minimum d'un aller-retour, affichée sur la page de réservation. Les suppléments et le
 * plafond restent réservés à l'administration.
 */
export async function GET() {
  return NextResponse.json({ minKm: (await getRoundTripRules()).minKm });
}
