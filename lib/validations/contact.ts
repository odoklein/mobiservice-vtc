/**
 * Contrôle des coordonnées du client, partagé par la page de réservation et le serveur.
 * (Le contrôle du domaine e-mail par DNS est dans lib/email/check-domain.ts, côté serveur.)
 */
import { parsePhoneNumberFromString } from 'libphonenumber-js/core';
import metadata from 'libphonenumber-js/max/metadata';

/* -------------------------------- téléphone ------------------------------- */

/**
 * Numéro au format international (« +33611223344 »), ou null s'il n'existe pas.
 * Un numéro saisi sans indicatif est lu comme un numéro français.
 */
export function normalizePhone(raw: string): string | null {
  const text = raw
    .trim()
    .replace(/^00/, '+')
    .replace(/\(0\)/, ''); // « +33 (0)6 … »
  const phone = parsePhoneNumberFromString(text, 'FR', metadata);
  return phone?.isValid() ? phone.number : null;
}

export const PHONE_ERROR =
  "Ce numéro de téléphone n'est pas valide. Pour un numéro étranger, commencez par l'indicatif du pays (ex. +41, +32).";

/* ---------------------------------- e-mail -------------------------------- */

const EMAIL_RE = /^[^\s@<>()[\],;:"\\]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/** Messageries dont on reconnaît les fautes de frappe (noms assez longs pour éviter les faux positifs). */
const COMMON_DOMAINS = [
  'gmail.com', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr',
  'yahoo.com', 'yahoo.fr', 'icloud.com', 'wanadoo.fr', 'laposte.net',
];

/** Vrais domaines qui ressemblent à une messagerie ci-dessus. */
const REAL_DOMAINS = new Set([
  ...COMMON_DOMAINS,
  'ymail.com', 'mail.com', 'email.com', 'hotmail.be', 'hotmail.ch', 'hotmail.de', 'hotmail.es', 'hotmail.it',
  'outlook.be', 'outlook.de', 'outlook.es', 'outlook.it', 'yahoo.de', 'yahoo.es', 'yahoo.it', 'yahoo.ca', 'yahoo.be',
]);

/** Vrai si une seule faute (lettre changée, ajoutée, oubliée ou deux lettres inversées) sépare a de b. */
function oneTypoApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** Message à afficher si l'adresse est mal écrite (null si elle semble correcte). */
export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (!EMAIL_RE.test(email) || email.includes('..')) return "Cette adresse e-mail n'est pas valide.";

  const [user, rawDomain] = [email.slice(0, email.lastIndexOf('@')), email.slice(email.lastIndexOf('@') + 1)];
  const domain = rawDomain.toLowerCase();
  if (REAL_DOMAINS.has(domain)) return null;
  const meant = COMMON_DOMAINS.find((d) => oneTypoApart(domain, d));
  return meant ? `Vérifiez votre adresse e-mail : vouliez-vous écrire ${user}@${meant} ?` : null;
}
