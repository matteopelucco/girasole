import { arrotonda } from './comunicazioneRetta';
import { ANNO_SCOLASTICO_MINIMO, BONIFICO_IN_BREVE, totaleRichiesto, type StatoPagamento } from './pagamentiBambino';

// Logica pura della quota di iscrizione in "Pagamenti bambino" (specs/60
// ISC-07..ISC-15, specs/59 ISC-16..ISC-22; issue #441). Nessun I/O. Una quota
// per bambino e anno scolastico, con lo stato del bonifico come per le rette
// ma separata dai mesi: entra solo nel totale complessivo dell'anno.

export type StatoQuota = 'in_attesa' | 'corretto' | 'importo_diverso';

export type RegistrazioneQuota = { stato: StatoQuota; importo_atteso: number | string | null };

// "Pagata" = il promemoria nella mail si spegne: bonifico corretto oppure con
// importo diverso (la differenza si gestisce a mano, specs/58).
export function quotaPagata(stato: StatoQuota): boolean {
  return stato !== 'in_attesa';
}

export type EsitoRigaQuota = 'riga' | 'non_impostata' | 'nessuna';

// Cosa mostrare sopra i mesi (ISC-07, ISC-08, ISC-09, ISC-13, ISC-14): una
// registrazione esistente si vede sempre; senza registrazione la riga c'è solo
// per un bambino attivo, nell'anno di riferimento e con prezzo maggiore di
// zero; con prezzo mancante (e solo in quel caso) si avvisa.
export function esitoRigaQuota(p: {
  registrazione: RegistrazioneQuota | null;
  bambinoAttivo: boolean;
  annoInizio: number;
  annoRiferimento: number;
  prezzoAttuale: number | null;
}): EsitoRigaQuota {
  if (p.registrazione) return 'riga';
  if (!p.bambinoAttivo || p.annoInizio !== p.annoRiferimento) return 'nessuna';
  if (p.prezzoAttuale === null) return 'non_impostata';
  return p.prezzoAttuale > 0 ? 'riga' : 'nessuna';
}

// Importo che conta per la riga e per il totale dell'anno (ISC-11, ISC-12,
// ISC-15): se pagata, quello atteso salvato (anche con importo diverso); se
// "da verificare", il prezzo attuale; senza prezzo valido, nessuno.
export function importoQuota(registrazione: RegistrazioneQuota | null, prezzoAttuale: number | null): number | null {
  if (registrazione && quotaPagata(registrazione.stato) && registrazione.importo_atteso !== null) {
    return Number(registrazione.importo_atteso);
  }
  return prezzoAttuale !== null && prezzoAttuale > 0 ? prezzoAttuale : null;
}

// Totale complessivo dell'anno: somma dei mesi comunicati più la quota (se
// conta), e quanto della cifra è quota ("di cui", null se non c'è).
export function totaleAnnoConQuota(
  comunicazioni: Parameters<typeof totaleRichiesto>[0],
  importo: number | null
): { totale: number; diCuiQuota: number | null } {
  return { totale: arrotonda(totaleRichiesto(comunicazioni) + (importo ?? 0)), diCuiQuota: importo };
}

// Stato in breve per la colonna "Stato": stesse parole dei mesi (PAG-25).
export function statoQuotaInBreve(q: { stato: StatoQuota; nota: string | null }): StatoPagamento['bonifico'] & {
  conNota: boolean;
} {
  const chiave = q.stato === 'importo_diverso' ? 'importo_errato' : q.stato;
  return { ...BONIFICO_IN_BREVE[chiave], conNota: (q.nota ?? '').trim() !== '' };
}

export const IMPORTO_RICEVUTO_MAX = 9999.99;

export type EsitoValidazione<T> = { ok: true; valore: T } | { ok: false; messaggio: string };

// Importo realmente ricevuto: positivo, fino a 9999,99, al più due decimali,
// con virgola o punto. Il limite è quello di `numeric(6,2)`.
export function validaImportoRicevuto(testo: string): EsitoValidazione<number> {
  const pulito = testo.trim().replace(',', '.');
  if (pulito === '') return { ok: false, messaggio: "Inserisci l'importo realmente ricevuto." };
  const valore = Number(pulito);
  if (!/^\d+(\.\d{1,2})?$/.test(pulito) || valore <= 0 || valore > IMPORTO_RICEVUTO_MAX) {
    return {
      ok: false,
      messaggio: "L'importo ricevuto deve essere maggiore di zero, al massimo 9999,99 e con al più due decimali.",
    };
  }
  return { ok: true, valore };
}

export const NOTA_BONIFICO_MAX = 500;

// Nota del bonifico con importo diverso: obbligatoria, al massimo 500
// caratteri (stesso limite del check nel database).
export function validaNotaBonifico(testo: string): EsitoValidazione<string> {
  const pulita = testo.trim();
  if (pulita === '') return { ok: false, messaggio: 'Scrivi una nota che spieghi la differenza.' };
  if (pulita.length > NOTA_BONIFICO_MAX) {
    return { ok: false, messaggio: `La nota può avere al massimo ${NOTA_BONIFICO_MAX} caratteri.` };
  }
  return { ok: true, valore: pulita };
}

// Anno scolastico ammesso per la quota: intero tra il minimo e l'anno di
// riferimento (calcolato dal server), mai nel futuro.
export function annoQuotaAmmesso(anno: unknown, annoRiferimento: number): anno is number {
  return (
    typeof anno === 'number' && Number.isInteger(anno) && anno >= ANNO_SCOLASTICO_MINIMO && anno <= annoRiferimento
  );
}
