// Nota pasto del giorno (specs/14, issue #455): riusa la colonna
// `pasti.note`. Il tetto è imposto qui e nel campo, non nel database,
// perché la nota finirà in una mail a un soggetto esterno.
export const NOTA_PASTO_MAX = 500;

export type EsitoNotaPasto = { ok: true; valore: string | null } | { ok: false; messaggio: string };

// Spazi ai bordi tolti, testo vuoto = nota cancellata (null), oltre il
// limite = errore. I caratteri si contano per punti di codice.
export function normalizzaNotaPasto(testo: string | null | undefined): EsitoNotaPasto {
  const pulito = (testo ?? '').trim();
  if (pulito === '') return { ok: true, valore: null };
  if ([...pulito].length > NOTA_PASTO_MAX) {
    return { ok: false, messaggio: `La nota pasto può essere lunga al massimo ${NOTA_PASTO_MAX} caratteri.` };
  }
  return { ok: true, valore: pulito };
}
