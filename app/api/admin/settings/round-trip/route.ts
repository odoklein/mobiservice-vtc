import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { DEFAULT_ROUND_TRIP_RULES, parseRoundTripRules, roundTripRulesProblem } from '@/lib/booking/trip-rules';
import { getStoredRoundTripRules, saveRoundTripRules } from '@/lib/settings/round-trip-settings';

/** GET /api/admin/settings/round-trip : règles de prix de l'aller-retour. */
export async function GET() {
  if (!(await getAdminFromRequest())) {
    return NextResponse.json({ message: 'Non autorisé' }, { status: 401 });
  }
  try {
    return NextResponse.json({ success: true, rules: (await getStoredRoundTripRules()) ?? DEFAULT_ROUND_TRIP_RULES });
  } catch (error) {
    console.error('Error fetching round-trip rules:', error);
    return NextResponse.json({ message: 'Impossible de charger les règles aller-retour' }, { status: 500 });
  }
}

/** PUT /api/admin/settings/round-trip : enregistre toutes les règles d'un coup. */
export async function PUT(request: NextRequest) {
  if (!(await getAdminFromRequest())) {
    return NextResponse.json({ message: 'Non autorisé' }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const rules = parseRoundTripRules(body);
  if (!rules) {
    return NextResponse.json({ message: roundTripRulesProblem(body) }, { status: 400 });
  }

  try {
    await saveRoundTripRules(rules);
    return NextResponse.json({ success: true, message: 'Règles aller-retour enregistrées', rules });
  } catch (error) {
    console.error('Error saving round-trip rules:', error);
    return NextResponse.json({ message: "Erreur serveur lors de l'enregistrement" }, { status: 500 });
  }
}
