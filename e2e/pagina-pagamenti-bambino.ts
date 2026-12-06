// Helper e2e per "Pagamenti bambino" (specs/60 PAG-16..PAG-22) e per la verifica
// del bonifico che vi si fa (specs/59; issue #417).
//
// Attesi dall'implementazione (nomi da rispettare; issue #435, PAG-24..PAG-27):
//   * ogni riga di mese è `tr#mese-AAAA-MM`; la cella "Stato" ha
//     `data-testid="stato-pagamento"`; un mese comunicato ha il pulsante
//     "Gestisci" (nome accessibile `Gestisci <mese anno>`);
//   * "Gestisci" apre la finestra `Pagamento di <nome> <cognome>, <mese anno>`
//     (scritta nel DOM dentro la riga) con le sezioni "Importi",
//     "Comunicazione", "Bonifico" e "Nota", e il pulsante "Chiudi";
//   * sezione "Bonifico": stato (testo) e pulsanti "Bonifico corretto",
//     "Importo diverso", "Annulla verifica", finestra `Importo bonifico diverso per <nome> <cognome>`;
//   * sezione "Nota": campo con nome `Nota per <nome> <cognome>, <mese anno>`,
//     pulsante "Salva", conferma "Nota salvata";
//   * in "Rette" ogni riga inviata ha lo stato del bonifico in sola lettura e
//     un link "Verifica il bonifico di <nome> <cognome>" (testo visibile "Verifica").
//
// I dati sono di un bambino fixture (e2e/fixture-bambino.ts), con login admin e
// chiave anon (RLS come l'app); la comunicazione si inserisce direttamente nel
// DB (niente email) e sparisce con il bambino (ON DELETE CASCADE).
import { expect, type Locator, type Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BambinoFixture } from './fixture-bambino';

export const PERCORSO_PAGAMENTI = '/admin/pagamenti-bambino';

// Anno di inizio dell'anno scolastico che contiene il mese "AAAA-MM".
export function annoScolasticoDi(mese: string): number {
  const [anno, m] = mese.split('-').map(Number);
  return m >= 9 ? anno : anno - 1;
}

export async function inserisciComunicazioneDaVerificare(
  db: SupabaseClient,
  bambino: BambinoFixture,
  mese: string,
  campi: { retta_mensile?: number; totale?: number; nota_pagamento?: string | null } = {}
): Promise<string> {
  const retta = campi.retta_mensile ?? 100;
  const { data, error } = await db
    .from('comunicazioni_retta')
    .insert({
      bambino_id: bambino.id,
      mese,
      retta_mensile: retta,
      costo_pasti: 0,
      conguaglio_pasti: 0,
      costo_pre_asilo: 0,
      costo_post_asilo: 0,
      costi_extra: 0,
      totale: campi.totale ?? retta,
      email_destinatario: 'e2e-pagamenti-bonifico@example.com',
      inviata_da_nome: 'E2E',
      ...(campi.nota_pagamento !== undefined ? { nota_pagamento: campi.nota_pagamento } : {}),
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`Inserimento della comunicazione di prova non riuscito: ${error?.message}`);
  return data.id as string;
}

// Legge la nota di pagamento salvata (null se vuota).
export async function leggiNotaPagamento(db: SupabaseClient, comunicazioneId: string): Promise<string | null> {
  const { data, error } = await db
    .from('comunicazioni_retta')
    .select('nota_pagamento')
    .eq('id', comunicazioneId)
    .single();
  if (error) throw new Error(`Lettura della nota non riuscita: ${error.message}`);
  return data.nota_pagamento as string | null;
}

export async function apriPagamentiBambino(page: Page, bambino: BambinoFixture, mese: string): Promise<Locator> {
  await page.goto(`${PERCORSO_PAGAMENTI}?bambino=${bambino.id}&anno=${annoScolasticoDi(mese)}`);
  const riga = rigaMese(page, mese);
  await expect(riga).toBeVisible();
  return riga;
}

export function rigaMese(page: Page, mese: string): Locator {
  return page.locator(`tr#mese-${mese}`);
}

export function campoNota(contenitore: Locator): Locator {
  return contenitore.getByRole('textbox', { name: /^Nota per / });
}

// Cella "Stato" della riga di un mese (PAG-25).
export function cellaStato(riga: Locator): Locator {
  return riga.getByTestId('stato-pagamento');
}

const NOMI_MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

// "2020-09" -> "settembre 2020".
export function etichettaMese(mese: string): string {
  const [anno, m] = mese.split('-').map(Number);
  return `${NOMI_MESI[m - 1]} ${anno}`;
}

export function bottoneGestisci(riga: Locator): Locator {
  return riga.getByRole('button', { name: /^Gestisci/ });
}

export function finestraGestione(page: Page, bambino: BambinoFixture, mese: string): Locator {
  return page.getByRole('dialog', { name: `Pagamento di ${bambino.nomeCompleto}, ${etichettaMese(mese)}` });
}

// Apre la finestra "Gestisci" del mese dalla sua riga e la ritorna (PAG-26).
export async function apriGestione(page: Page, riga: Locator, bambino: BambinoFixture, mese: string): Promise<Locator> {
  await bottoneGestisci(riga).click();
  const finestra = finestraGestione(page, bambino, mese);
  await expect(finestra).toBeVisible();
  return finestra;
}

// Apre la pagina sul mese e la sua finestra "Gestisci".
export async function apriGestioneMese(
  page: Page,
  bambino: BambinoFixture,
  mese: string
): Promise<{ riga: Locator; finestra: Locator }> {
  const riga = await apriPagamentiBambino(page, bambino, mese);
  const finestra = await apriGestione(page, riga, bambino, mese);
  return { riga, finestra };
}

export function finestraImportoDiverso(page: Page, bambino: BambinoFixture): Locator {
  return page.getByRole('dialog', { name: `Importo bonifico diverso per ${bambino.nomeCompleto}` });
}

// Marca il bonifico come "importo diverso" dalla finestra "Gestisci" del mese.
export async function marcaImportoDiverso(
  page: Page,
  gestione: Locator,
  bambino: BambinoFixture,
  importoRicevuto: string,
  nota: string,
  meseCompetenza?: string
): Promise<void> {
  await gestione.getByRole('button', { name: 'Importo diverso' }).click();
  const popup = finestraImportoDiverso(page, bambino);
  await expect(popup).toBeVisible();
  await popup.getByLabel('Importo ricevuto (€)').fill(importoRicevuto);
  await popup.getByLabel('Nota bonifico').fill(nota);
  // Per un mese passato il mese proposto sarebbe già trascorso: se ne sceglie uno valido.
  if (meseCompetenza) await popup.getByLabel('Mese su cui conteggiare la differenza').fill(meseCompetenza);
  await popup.getByRole('button', { name: 'Conferma' }).click();
  await expect(gestione.getByRole('button', { name: 'Annulla verifica' })).toBeVisible({ timeout: 20_000 });
}

// --- "Modifica importi" (specs/60 PAG-02..PAG-15; issue #421) -----------------
//
// Attesi dall'implementazione (nomi da rispettare):
//   * nella finestra "Gestisci" di ogni mese comunicato: pulsante "Modifica importi"
//     (disattivato col bonifico verificato, con la spiegazione accanto), "Storico
//     modifiche" (solo se il mese è stato modificato) e, se modificato,
//     "Modificata il … da …" e "Totale della mail: X €";
//   * finestra `Modifica importi di <nome> <cognome>, <mese anno>` con un campo
//     `<Voce> (€)` per ciascuna delle dieci voci, `Nota costi extra`,
//     `Nota credito/debito`, `Motivo della modifica (obbligatorio)`, il totale
//     `Totale: X €`, i pulsanti "Annulla" e "Salva".

export type VociRiga = {
  retta_mensile: number;
  marca_da_bollo?: number;
  costo_pasti?: number;
  conguaglio_pasti?: number;
  costo_pre_asilo?: number;
  costo_post_asilo?: number;
  gettoni_pre_asilo?: number;
  numero_gettoni_pre_asilo?: number;
  gettoni_post_asilo?: number;
  numero_gettoni_post_asilo?: number;
  costi_extra?: number;
  note_costi_extra?: string;
  credito_debito?: number;
  nota_credito_debito?: string;
  totale: number;
  bonifico_stato?: 'in_attesa' | 'corretto' | 'importo_errato';
};

// Inserisce una comunicazione con tutte le voci scelte (default 0), sul mese dato.
export async function inserisciComunicazioneConVoci(
  db: SupabaseClient,
  bambino: BambinoFixture,
  mese: string,
  voci: VociRiga
): Promise<string> {
  const corretto = voci.bonifico_stato === 'corretto' || voci.bonifico_stato === 'importo_errato';
  const { data, error } = await db
    .from('comunicazioni_retta')
    .insert({
      bambino_id: bambino.id,
      mese,
      costo_pasti: 0,
      conguaglio_pasti: 0,
      costo_pre_asilo: 0,
      costo_post_asilo: 0,
      costi_extra: 0,
      email_destinatario: 'e2e-modifica-importi@example.com',
      inviata_da_nome: 'E2E',
      ...(corretto ? { bonifico_importo_ricevuto: voci.totale } : {}),
      ...voci,
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`Inserimento della comunicazione di prova non riuscito: ${error?.message}`);
  return data.id as string;
}

export type RigaComunicazione = Record<string, string | number | null>;

export async function leggiComunicazione(db: SupabaseClient, id: string): Promise<RigaComunicazione> {
  const { data, error } = await db.from('comunicazioni_retta').select('*').eq('id', id).single();
  if (error) throw new Error(`Lettura della comunicazione non riuscita: ${error.message}`);
  return data as RigaComunicazione;
}

export async function leggiStorico(db: SupabaseClient, comunicazioneId: string): Promise<RigaComunicazione[]> {
  const { data, error } = await db
    .from('modifiche_comunicazioni_retta')
    .select('*')
    .eq('comunicazione_id', comunicazioneId)
    .order('modificata_il', { ascending: false });
  if (error) throw new Error(`Lettura dello storico non riuscita: ${error.message}`);
  return (data ?? []) as RigaComunicazione[];
}

// Modifica una retta dal DB con la funzione, come farebbe l'app (sessione admin,
// chiave anon): serve a preparare i dati senza passare dalla finestra.
export async function modificaViaFunzione(
  db: SupabaseClient,
  comunicazioneId: string,
  motivo: string,
  voci: Partial<Record<keyof VociRiga, number>> & { retta_mensile: number },
  note: { extra?: string | null; creditoDebito?: string | null } = {}
): Promise<void> {
  const attuale = await leggiComunicazione(db, comunicazioneId);
  const valore = (chiave: string) => Number((voci as Record<string, number | undefined>)[chiave] ?? attuale[chiave]);
  const { error } = await db.rpc('modifica_importi_comunicazione_retta', {
    p_comunicazione_id: comunicazioneId,
    p_motivo: motivo,
    p_retta_mensile: valore('retta_mensile'),
    p_marca_da_bollo: valore('marca_da_bollo'),
    p_costo_pasti: valore('costo_pasti'),
    p_conguaglio_pasti: valore('conguaglio_pasti'),
    p_costo_pre_asilo: valore('costo_pre_asilo'),
    p_costo_post_asilo: valore('costo_post_asilo'),
    p_gettoni_pre_asilo: valore('gettoni_pre_asilo'),
    p_gettoni_post_asilo: valore('gettoni_post_asilo'),
    p_costi_extra: valore('costi_extra'),
    p_credito_debito: valore('credito_debito'),
    p_note_costi_extra: note.extra !== undefined ? note.extra : (attuale.note_costi_extra as string | null),
    p_nota_credito_debito:
      note.creditoDebito !== undefined ? note.creditoDebito : (attuale.nota_credito_debito as string | null),
  });
  if (error) throw new Error(`Modifica via funzione non riuscita: ${error.message}`);
}

export function bottoneModificaImporti(gestione: Locator): Locator {
  return gestione.getByRole('button', { name: 'Modifica importi' });
}

export function finestraModificaImporti(page: Page, bambino: BambinoFixture, meseEtichetta: string): Locator {
  return page.getByRole('dialog', { name: `Modifica importi di ${bambino.nomeCompleto}, ${meseEtichetta}` });
}

export function campoVoce(finestra: Locator, voce: string): Locator {
  return finestra.getByLabel(`${voce} (€)`, { exact: true });
}

export function campoMotivo(finestra: Locator): Locator {
  return finestra.getByLabel('Motivo della modifica (obbligatorio)');
}

export function pulsanteSalvaModifica(finestra: Locator): Locator {
  return finestra.getByRole('button', { name: 'Salva', exact: true });
}

// Apre la finestra "Modifica importi" dalla finestra "Gestisci" del mese e la ritorna.
export async function apriModificaImporti(
  page: Page,
  gestione: Locator,
  bambino: BambinoFixture,
  meseEtichetta: string
): Promise<Locator> {
  await bottoneModificaImporti(gestione).click();
  const finestra = finestraModificaImporti(page, bambino, meseEtichetta);
  await expect(finestra).toBeVisible();
  return finestra;
}

// --- Quota di iscrizione (specs/60 ISC-07..ISC-15, specs/59 ISC-16..ISC-22; issue #441) ---
//
// Attesi dall'implementazione (nomi da rispettare):
//   * tabella `quote_iscrizione` (bambino_id, anno_inizio, stato 'in_attesa' |
//     'corretto' | 'importo_diverso', importo_atteso, importo_ricevuto,
//     nota_bonifico, nota, registrata_da_nome, registrata_il): l'admin (anon key,
//     RLS) la scrive direttamente come fa l'app; `registrata_da` può restare nullo
//     nelle righe di prova e nessun vincolo deve impedire gli inserimenti sotto;
//   * la riga della quota è `tr#quota-iscrizione-AAAA` (AAAA = anno di inizio),
//     sopra `tr#mese-AAAA-09`; l'etichetta "Quota di iscrizione AAAA/AAAA+1" è in
//     una cella normale (NON un `rowheader`: i dieci `rowheader` dei mesi restano dieci);
//     importo "112,00 €" nella sua cella, scritta "bonifico separato", cella
//     `data-testid="stato-pagamento"` come per i mesi, pulsante "Gestisci" con
//     nome `Gestisci quota di iscrizione AAAA/AAAA+1`;
//   * al posto della riga, con prezzo mancante: `data-testid="quota-non-impostata"`
//     con "Quota di iscrizione non impostata" e un link "Prezzi";
//   * "Gestisci" apre la finestra `Quota di iscrizione di <nome cognome>, AAAA/AAAA+1`
//     con riepilogo ("Importo atteso", stato; se registrata "Registrata il … da …"),
//     poi h3 "Bonifico" (stesse azioni e testi dei mesi: "Bonifico da verificare",
//     "Bonifico corretto", "Importo diverso", "Annulla verifica", "Bonifico ricevuto
//     (importo corretto|diverso)"), poi h3 "Nota" (campo `Nota per <nome cognome>, …`,
//     "Salva", "Nota salvata"); niente "Modifica importi" né "Annulla invio";
//   * finestra "Importo diverso" = `Importo bonifico diverso per <nome cognome>` con
//     'Importo ricevuto (€)' e 'Nota bonifico', SENZA il campo del mese; dopo la
//     conferma un avviso con "a mano" e un link "vai alla scheda";
//   * dopo "Annulla verifica" di un "importo diverso": avviso "ricontrolla i
//     crediti/debiti" con link "vai alla scheda" (come per le rette);
//   * in fondo, "Totale richiesto" (riga del piede) e, se la quota conta, sotto
//     "di cui quota di iscrizione 112,00 €".

export type StatoQuotaDb = 'in_attesa' | 'corretto' | 'importo_diverso';

export function etichettaAnno(anno: number): string {
  return `${anno}/${anno + 1}`;
}

export function rigaQuota(page: Page, anno: number): Locator {
  return page.locator(`tr#quota-iscrizione-${anno}`);
}

export function bottoneGestisciQuota(riga: Locator, anno: number): Locator {
  return riga.getByRole('button', { name: `Gestisci quota di iscrizione ${etichettaAnno(anno)}` });
}

export function finestraQuota(page: Page, bambino: BambinoFixture, anno: number): Locator {
  return page.getByRole('dialog', {
    name: `Quota di iscrizione di ${bambino.nomeCompleto}, ${etichettaAnno(anno)}`,
  });
}

export function pagamentiBambinoUrl(bambino: BambinoFixture, anno: number): string {
  return `${PERCORSO_PAGAMENTI}?bambino=${bambino.id}&anno=${anno}`;
}

// Anno di inizio dell'anno scolastico di riferimento (fuso Europe/Rome), come la pagina.
export function annoRiferimentoRoma(): number {
  const [anno, mese] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit' })
    .format(new Date())
    .split('-')
    .map(Number);
  return mese >= 9 ? anno : anno - 1;
}

export async function apriQuota(page: Page, bambino: BambinoFixture, anno: number): Promise<Locator> {
  await page.goto(pagamentiBambinoUrl(bambino, anno));
  const riga = rigaQuota(page, anno);
  await expect(riga).toBeVisible();
  return riga;
}

export async function apriGestioneQuota(
  page: Page,
  bambino: BambinoFixture,
  anno: number
): Promise<{ riga: Locator; finestra: Locator }> {
  const riga = await apriQuota(page, bambino, anno);
  await bottoneGestisciQuota(riga, anno).click();
  const finestra = finestraQuota(page, bambino, anno);
  await expect(finestra).toBeVisible();
  return { riga, finestra };
}

export type CampiQuota = {
  stato?: StatoQuotaDb;
  importo_atteso?: number | null;
  importo_ricevuto?: number | null;
  nota_bonifico?: string | null;
  nota?: string | null;
};

// Registra direttamente la quota di un bambino per un anno (come la scriverebbe l'app).
export async function inserisciQuota(
  db: SupabaseClient,
  bambino: BambinoFixture,
  anno: number,
  campi: CampiQuota = {}
): Promise<string> {
  const stato = campi.stato ?? 'in_attesa';
  const registrata = stato !== 'in_attesa';
  const atteso = campi.importo_atteso ?? (registrata ? 112 : null);
  const { data, error } = await db
    .from('quote_iscrizione')
    .insert({
      bambino_id: bambino.id,
      anno_inizio: anno,
      stato,
      importo_atteso: atteso,
      importo_ricevuto: campi.importo_ricevuto ?? (stato === 'corretto' ? atteso : null),
      nota_bonifico: campi.nota_bonifico ?? (stato === 'importo_diverso' ? 'Nota bonifico di prova' : null),
      nota: campi.nota ?? null,
      ...(registrata ? { registrata_da_nome: 'E2E', registrata_il: new Date().toISOString() } : {}),
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`Inserimento della quota di prova non riuscito: ${error?.message}`);
  return data.id as string;
}

export type RigaQuotaDb = {
  id: string;
  bambino_id: string;
  anno_inizio: number;
  stato: StatoQuotaDb;
  importo_atteso: string | number | null;
  importo_ricevuto: string | number | null;
  nota_bonifico: string | null;
  nota: string | null;
  registrata_da_nome: string | null;
  registrata_il: string | null;
};

export async function leggiQuote(db: SupabaseClient, bambinoId: string): Promise<RigaQuotaDb[]> {
  const { data, error } = await db.from('quote_iscrizione').select('*').eq('bambino_id', bambinoId);
  if (error) throw new Error(`Lettura delle quote non riuscita: ${error.message}`);
  return (data ?? []) as RigaQuotaDb[];
}

// Marca "importo diverso" dalla finestra della quota (senza mese di competenza).
export async function marcaQuotaImportoDiverso(
  page: Page,
  gestione: Locator,
  bambino: BambinoFixture,
  importoRicevuto: string,
  nota: string
): Promise<void> {
  await gestione.getByRole('button', { name: 'Importo diverso' }).click();
  const popup = finestraImportoDiverso(page, bambino);
  await expect(popup).toBeVisible();
  await expect(popup.getByLabel('Mese su cui conteggiare la differenza')).toHaveCount(0);
  await popup.getByLabel('Importo ricevuto (€)').fill(importoRicevuto);
  await popup.getByLabel('Nota bonifico').fill(nota);
  await popup.getByRole('button', { name: 'Conferma' }).click();
  await expect(gestione.getByRole('button', { name: 'Annulla verifica' })).toBeVisible({ timeout: 20_000 });
}

// Riga del piede della tabella con "Totale richiesto".
export function rigaTotaleRichiesto(page: Page): Locator {
  return page.getByRole('row', { name: /Totale richiesto/ });
}

// Misure di scorrimento orizzontale della tabella e della pagina (PAG-23, ISC-07).
export async function misureScorrimento(page: Page) {
  return page.evaluate(() => {
    const tabella = document.querySelector('table')!;
    const contenitore = tabella.parentElement!;
    return {
      paginaScroll: document.documentElement.scrollWidth,
      paginaLarga: document.documentElement.clientWidth,
      contenitoreScroll: contenitore.scrollWidth,
      contenitoreLarga: contenitore.clientWidth,
      tabellaScroll: tabella.scrollWidth,
      tabellaLarga: tabella.clientWidth,
    };
  });
}

// Comunicazione che conteneva il promemoria della quota (specs/56 ISC-28; ISC-37).
// ASSUNZIONE sui nomi delle colonne (la spec 56 non li fissa): da confermare o
// correggere con l'implementer.
export async function inserisciComunicazioneConPromemoria(
  db: SupabaseClient,
  bambino: BambinoFixture,
  mese: string,
  importoPromemoria: number | null
): Promise<string> {
  const { data, error } = await db
    .from('comunicazioni_retta')
    .insert({
      bambino_id: bambino.id,
      mese,
      retta_mensile: 100,
      costo_pasti: 0,
      conguaglio_pasti: 0,
      costo_pre_asilo: 0,
      costo_post_asilo: 0,
      costi_extra: 0,
      totale: 100,
      email_destinatario: 'e2e-quota@example.com',
      inviata_da_nome: 'E2E',
      promemoria_iscrizione_incluso: importoPromemoria !== null,
      promemoria_iscrizione_importo: importoPromemoria,
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`Inserimento della comunicazione di prova non riuscito: ${error?.message}`);
  return data.id as string;
}
