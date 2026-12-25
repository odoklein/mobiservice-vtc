import { db } from '@/lib/db';
import { companySettings } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { DEFAULT_ROUND_TRIP_RULES, parseRoundTripRules, type RoundTripRules } from '@/lib/booking/trip-rules';

/**
 * Règles de prix de l'aller-retour (distance minimum, suppléments, plafond).
 *
 * Stockées dans company_settings (clé `round_trip_rules`, JSON) depuis l'admin « Tarifs >
 * Aller-retour ». Sans valeur enregistrée, DEFAULT_ROUND_TRIP_RULES s'applique.
 */
export const ROUND_TRIP_SETTING_KEY = 'round_trip_rules';

/** Règles enregistrées, ou null s'il n'y en a pas (lève une erreur si la base est indisponible). */
export async function getStoredRoundTripRules(): Promise<RoundTripRules | null> {
  const rows = await db
    .select()
    .from(companySettings)
    .where(eq(companySettings.settingKey, ROUND_TRIP_SETTING_KEY))
    .limit(1);

  const raw = rows[0]?.settingValue;
  if (!raw) return null;
  try {
    const rules = parseRoundTripRules(JSON.parse(raw));
    if (!rules) console.warn('[ALLER-RETOUR] Règles enregistrées invalides, règles par défaut utilisées');
    return rules;
  } catch {
    console.warn('[ALLER-RETOUR] Règles enregistrées illisibles, règles par défaut utilisées');
    return null;
  }
}

let cache: RoundTripRules | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 30 * 1000; // 30 s (le cache est propre à chaque instance serveur)

/** Règles utilisées par la tarification (cache 30 s ; base indisponible : dernières règles connues). */
export async function getRoundTripRules(): Promise<RoundTripRules> {
  const now = Date.now();
  if (cache && now - cacheTimestamp < CACHE_TTL) return cache;

  let rules = cache ?? DEFAULT_ROUND_TRIP_RULES;
  try {
    rules = (await getStoredRoundTripRules()) ?? DEFAULT_ROUND_TRIP_RULES;
  } catch (error) {
    console.warn('[ALLER-RETOUR] Lecture impossible, dernières règles connues utilisées:', error);
  }

  cache = rules;
  cacheTimestamp = now;
  return rules;
}

/** Enregistre les règles et vide le cache pour que le prochain devis les utilise. */
export async function saveRoundTripRules(rules: RoundTripRules): Promise<void> {
  const value = JSON.stringify(rules);
  await db
    .insert(companySettings)
    .values({
      settingKey: ROUND_TRIP_SETTING_KEY,
      settingValue: value,
      settingType: 'json',
      category: 'pricing',
      description: "Aller-retour : distance minimum, suppléments par palier (TTC) et plafond à deux allers simples",
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: companySettings.settingKey,
      set: { settingValue: value, updatedAt: new Date() },
    });
  invalidateRoundTripCache();
}

export function invalidateRoundTripCache() {
  cache = null;
  cacheTimestamp = 0;
}
