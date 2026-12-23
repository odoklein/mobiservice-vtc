import { Resolver } from 'dns/promises';

/** Codes DNS qui prouvent que le nom n'existe pas ou n'a pas l'enregistrement demandé. */
const ABSENT = new Set(['ENOTFOUND', 'ENODATA']);

/**
 * Le domaine d'une adresse e-mail peut-il recevoir du courrier ?
 *
 * Faux seulement si le DNS le dit clairement (domaine inexistant, ou qui refuse tout courrier
 * comme hmail.com). Si le DNS ne répond pas, on laisse passer : une panne ne doit pas bloquer
 * les réservations, et le code à 6 chiffres vérifie ensuite l'adresse elle-même.
 */
export async function domainAcceptsMail(email: string): Promise<boolean> {
  const domain = email.slice(email.lastIndexOf('@') + 1).trim().toLowerCase();
  const resolver = new Resolver({ timeout: 2000, tries: 2 });

  try {
    const mx = await resolver.resolveMx(domain);
    // « MX . » : le domaine annonce qu'il n'accepte aucun e-mail (RFC 7505)
    if (mx.length > 0) return mx.some((r) => r.exchange !== '' && r.exchange !== '.');
  } catch (error) {
    if (!ABSENT.has((error as NodeJS.ErrnoException).code ?? '')) return true;
  }

  // Sans MX, le courrier est remis à l'adresse IP du domaine, s'il en a une
  try {
    return (await resolver.resolve4(domain)).length > 0;
  } catch (error) {
    return !ABSENT.has((error as NodeJS.ErrnoException).code ?? '');
  }
}
