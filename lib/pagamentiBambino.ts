import { arrotonda } from './comunicazioneRetta';

// Logica pura della vista "Pagamenti bambino" (specs/60 -
// pagamenti-bambino.md): anno scolastico, mesi da mostrare e voci che
// compongono l'importo richiesto. Nessun I/O. Gli importi NON sono mai
// ricalcolati: arrivano dalla comunicazione registrata
// (`comunicazioni_retta`, specs/56), cioè sono esattamente quelli della mail.

// Anno minimo raggiungibile navigando all'indietro: serve solo a scartare
// valori assurdi in query string.
export const ANNO_SCOLASTICO_MINIMO = 2000;

// Anno di inizio (settembre) dell'anno scolastico che contiene il mese
// "YYYY-MM": da settembre a dicembre è quello che inizia quel settembre, da
// gennaio ad agosto quello iniziato il settembre precedente.
export function annoScolasticoDelMese(mese: string): number {
  const [anno, m] = mese.split('-').map(Number);
  return m >= 9 ? anno : anno - 1;
}

// Anno scolastico da mostrare (anno di inizio): quello richiesto in query
// string se è un intero di 4 cifre tra ANNO_SCOLASTICO_MINIMO e l'anno di
// riferimento (mai oltre); altrimenti il riferimento.
export function annoScolasticoRichiesto(richiesto: string | undefined, riferimento: number): number {
  if (!richiesto || !/^\d{4}$/.test(richiesto)) return riferimento;
  const anno = Number(richiesto);
  if (anno < ANNO_SCOLASTICO_MINIMO || anno > riferimento) return riferimento;
  return anno;
}

// "2026/2027" per l'anno scolastico che inizia nel 2026.
export function etichettaAnnoScolastico(annoInizio: number): string {
  return `${annoInizio}/${annoInizio + 1}`;
}

// I dieci mesi con retta, da settembre a giugno, come "YYYY-MM".
export function mesiAnnoScolastico(annoInizio: number): string[] {
  const mesi: string[] = [];
  for (let m = 9; m <= 12; m++) mesi.push(`${annoInizio}-${String(m).padStart(2, '0')}`);
  for (let m = 1; m <= 6; m++) mesi.push(`${annoInizio + 1}-${String(m).padStart(2, '0')}`);
  return mesi;
}

// Una comunicazione registrata (colonne numeriche di `comunicazioni_retta`:
// numeric di Postgres, che PostgREST può restituire come numero o stringa).
export type ComunicazioneImporti = {
  retta_mensile: number | string;
  marca_da_bollo: number | string;
  costo_pasti: number | string;
  conguaglio_pasti: number | string;
  costo_pre_asilo: number | string;
  costo_post_asilo: number | string;
  // Gettoni del mese precedente (#400); assenti = 0 (rette di prima).
  gettoni_pre_asilo?: number | string;
  numero_gettoni_pre_asilo?: number;
  gettoni_post_asilo?: number | string;
  numero_gettoni_post_asilo?: number;
  costi_extra: number | string;
  note_costi_extra: string | null;
  credito_debito: number | string;
  nota_credito_debito: string | null;
  totale: number | string;
};

export type VoceImporto = { etichetta: string; importo: number; nota: string | null; numeroGettoni?: number };

// Intestazioni delle colonne delle voci, nell'ordine della tabella di "Rette"
// (specs/56) — stessa sequenza usata da `vociComunicazione`.
export const ETICHETTE_VOCI = [
  'Retta mensile',
  'Marca da bollo',
  'Pasti',
  'Conguaglio pasti',
  'Pre-asilo',
  'Post-asilo',
  'Gettoni pre-asilo',
  'Gettoni post-asilo',
  'Costi extra',
  'Credito/Debito',
] as const;

// Le voci che compongono l'importo di una comunicazione, nell'ordine di
// ETICHETTE_VOCI. Le note accompagnano solo costi extra e credito/debito.
export function vociComunicazione(c: ComunicazioneImporti): VoceImporto[] {
  const note: Record<string, string | null> = {
    'Costi extra': c.note_costi_extra,
    'Credito/Debito': c.nota_credito_debito,
  };
  const importi = [
    c.retta_mensile,
    c.marca_da_bollo,
    c.costo_pasti,
    c.conguaglio_pasti,
    c.costo_pre_asilo,
    c.costo_post_asilo,
    c.gettoni_pre_asilo ?? 0,
    c.gettoni_post_asilo ?? 0,
    c.costi_extra,
    c.credito_debito,
  ];
  const numeri: Record<string, number> = {
    'Gettoni pre-asilo': c.numero_gettoni_pre_asilo ?? 0,
    'Gettoni post-asilo': c.numero_gettoni_post_asilo ?? 0,
  };
  return ETICHETTE_VOCI.map((etichetta, i) => ({
    etichetta,
    importo: Number(importi[i]),
    nota: note[etichetta]?.trim() || null,
    ...(etichetta in numeri ? { numeroGettoni: numeri[etichetta] } : {}),
  }));
}

// Somma dei totali registrati (non delle voci: il totale comunicato è quello
// salvato al momento dell'invio). Arrotondata al centesimo.
export function totaleRichiesto(comunicazioni: Pick<ComunicazioneImporti, 'totale'>[]): number {
  return arrotonda(comunicazioni.reduce((somma, c) => somma + Number(c.totale), 0));
}

// Nota privata per riga (specs/60, PAG-05..PAG-08): lunghezza massima, uguale
// al CHECK della colonna `nota_pagamento` (migration 0073).
export const NOTA_PAGAMENTO_MAX = 500;

export type EsitoNotaPagamento = { ok: true; valore: string | null } | { ok: false; messaggio: string };

// Pulisce e controlla il testo di una nota: spazi ai bordi tolti, testo vuoto
// = nota cancellata (null), oltre il limite = errore. I caratteri si contano
// come li conta Postgres (`char_length`), cioè per punti di codice.
export function normalizzaNotaPagamento(testo: string | null | undefined): EsitoNotaPagamento {
  const pulito = (testo ?? '').trim();
  if (pulito === '') return { ok: true, valore: null };
  if ([...pulito].length > NOTA_PAGAMENTO_MAX) {
    return { ok: false, messaggio: `La nota può essere lunga al massimo ${NOTA_PAGAMENTO_MAX} caratteri.` };
  }
  return { ok: true, valore: pulito };
}

// Indirizzo della riga di un mese in "Pagamenti bambino" (link "Verifica" di
// "Rette", PAG-04): bambino, anno scolastico del mese e ancora della riga.
export function hrefVerificaBonifico(bambinoId: string, mese: string): string {
  return `/admin/pagamenti-bambino?bambino=${encodeURIComponent(bambinoId)}&anno=${annoScolasticoDelMese(mese)}#mese-${mese}`;
}

// --- Stato del pagamento per riga e "Annulla invio" (specs/60, PAG-25, PAG-27; issue #435) ---

export type StatoBonificoRetta = 'in_attesa' | 'corretto' | 'importo_errato';

export type StatoPagamento = {
  // Comunicazione: data d'invio o, se gli importi sono stati corretti, quella dell'ultima modifica.
  comunicazione: { testo: 'Inviata il' | 'Modificata il'; istante: string };
  bonifico: {
    etichetta: 'Da verificare' | 'Pagato' | 'Pagato, importo diverso';
    tono: 'neutro' | 'successo' | 'attenzione';
  };
  // C'è una nota privata (con del testo).
  conNota: boolean;
};

export const BONIFICO_IN_BREVE: Record<StatoBonificoRetta, StatoPagamento['bonifico']> = {
  in_attesa: { etichetta: 'Da verificare', tono: 'neutro' },
  corretto: { etichetta: 'Pagato', tono: 'successo' },
  importo_errato: { etichetta: 'Pagato, importo diverso', tono: 'attenzione' },
};

// Riassunto della colonna "Stato" di un mese comunicato.
export function statoPagamento(c: {
  inviata_il: string;
  modificata_il: string | null;
  bonifico_stato: StatoBonificoRetta;
  nota_pagamento: string | null;
}): StatoPagamento {
  return {
    comunicazione: c.modificata_il
      ? { testo: 'Modificata il', istante: c.modificata_il }
      : { testo: 'Inviata il', istante: c.inviata_il },
    bonifico: BONIFICO_IN_BREVE[c.bonifico_stato],
    conNota: (c.nota_pagamento ?? '').trim() !== '',
  };
}

// "Annulla invio" (specs/56, specs/60 PAG-27): solo per il mese corrente e con
// il bonifico ancora da verificare. Vale per la pagina e per il server.
export function annullaInvioPossibile(
  mese: string,
  meseCorrente: string,
  bonificoStato: StatoBonificoRetta
): { possibile: true } | { possibile: false; motivo: string } {
  if (mese !== meseCorrente) return { possibile: false, motivo: "L'invio si annulla solo nel mese corrente." };
  if (bonificoStato !== 'in_attesa') {
    return { possibile: false, motivo: "Il bonifico è già verificato: l'invio non si può più annullare." };
  }
  return { possibile: true };
}
