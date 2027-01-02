// Selettori e aiuti e2e per l'anno scolastico su "Sezioni e bambini"
// (specs/65 - anno-scolastico.md, ANN-01..ANN-05, issue #464).
//
// Nomi attesi dall'implementazione:
//   * `/admin?anno=<id>`: l'anno scelto (senza parametro, o con id non valido,
//     l'anno attivo), con nome e stato in `data-testid="anno-scelto"`;
//   * navigazione `aria-label="Anno scolastico"` con un link per anno;
//   * form "Crea anno" con i campi "Anno scolastico", "Data di inizio",
//     "Data di fine" (solo se non c'è un anno in preparazione);
//   * tabella `anni_scolastici` con `stato`, `data_inizio`, `data_fine`.
//
// SICUREZZA. Il client del database è quello degli altri e2e (chiave anon +
// login admin, RLS attiva; mai la service_role key). Un anno "concluso" non si
// può creare da lì (né dall'app, finché non c'è il passaggio d'anno): solo per
// quel caso si usa `psql` sul database LOCALE della CI (SUPABASE_DB_URL_LOCALE,
// già usato da scripts/query-db-test.mts), con lo stesso controllo
// `urlDbLocaleValido` che rifiuta ogni indirizzo non di questo computer.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Locator, Page } from '@playwright/test';
import { urlDbLocaleValido } from '../lib/queryDbTest';
import { formCreaSezione, campoTipoNuovaSezione } from './pagina-prezzi';
import { clickEAttendiAzione } from './helpers';

// Prefisso delle sezioni create dai test di ANN: "Zz" le mette in fondo agli
// elenchi ordinati per nome, così i test di altri file che scelgono la prima
// sezione di una tendina (index: 1) non le prendono.
export const PREFISSO_SEZIONE = 'Zz E2eAnno';

// Messaggi d'errore (ANN-03): basta che spieghino il problema.
export const ERRORE_ANNO_ESISTENTE = /esiste già|già (esistente|presente|creato)/i;
export const ERRORE_SECONDA_PREPARAZIONE = /in preparazione/i;
export const ERRORE_NON_SEGUE = /segu|successiv/i;
export const ERRORE_DATE = /(?=[\s\S]*fine)(?=[\s\S]*inizio)/i;

export type Anno = {
  id: string;
  nome: string;
  stato: 'in_preparazione' | 'attivo' | 'concluso';
  data_inizio: string;
  data_fine: string;
};

export function nomeSezioneUnico(etichetta: string): string {
  return `${PREFISSO_SEZIONE} ${etichetta} ${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

// L'anno che segue `attivo` dopo `salto` anni: nome e date proposte (ANN-02).
export function annoCheSegue(attivo: Anno, salto = 1) {
  const inizio = Number(attivo.nome.slice(0, 4)) + salto;
  return {
    nome: `${inizio}/${inizio + 1}`,
    data_inizio: `${inizio}-09-01`,
    data_fine: `${inizio + 1}-06-30`,
  };
}

// --- Database -------------------------------------------------------------

export async function leggiAnni(db: SupabaseClient): Promise<Anno[]> {
  const { data, error } = await db
    .from('anni_scolastici')
    .select('id, nome, stato, data_inizio, data_fine')
    .order('nome');
  if (error || !data) throw new Error(`Lettura degli anni non riuscita: ${error?.message ?? 'nessuna riga'}`);
  return data as Anno[];
}

export async function annoAttivo(db: SupabaseClient): Promise<Anno> {
  const attivi = (await leggiAnni(db)).filter((anno) => anno.stato === 'attivo');
  if (attivi.length !== 1) throw new Error(`Atteso un solo anno attivo, trovati ${attivi.length}`);
  return attivi[0];
}

export async function creaAnnoInPreparazione(db: SupabaseClient): Promise<Anno> {
  const nuovo = annoCheSegue(await annoAttivo(db));
  const { data, error } = await db
    .from('anni_scolastici')
    .insert({ ...nuovo, stato: 'in_preparazione' })
    .select('id, nome, stato, data_inizio, data_fine')
    .single();
  if (error || !data) throw new Error(`Creazione dell'anno in preparazione non riuscita: ${error?.message ?? 'nessuna riga'}`);
  return data as Anno;
}

export async function creaSezioneDiAnno(db: SupabaseClient, annoId: string, nome: string): Promise<string> {
  const { data, error } = await db
    .from('sezioni')
    .insert({ nome, tipo: 'materna', anno_scolastico_id: annoId })
    .select('id')
    .single();
  if (error || !data) throw new Error(`Creazione della sezione di prova non riuscita: ${error?.message ?? 'nessuna riga'}`);
  return data.id as string;
}

export async function sezioniPerNome(db: SupabaseClient, nome: string) {
  const { data, error } = await db.from('sezioni').select('id, anno_scolastico_id').eq('nome', nome);
  if (error || !data) throw new Error(`Lettura delle sezioni non riuscita: ${error?.message ?? 'nessuna riga'}`);
  return data as { id: string; anno_scolastico_id: string }[];
}

// Elimina le sezioni di prova e l'anno in preparazione, anche se rimasti da un
// test fallito. Ritorna false (e non tocca l'anno) se nell'anno in preparazione
// ci sono classi non create dai test: sono dati di qualcuno.
export async function pulisciAnnoInPreparazione(db: SupabaseClient): Promise<boolean> {
  const { error: erroreSezioni } = await db.from('sezioni').delete().like('nome', `${PREFISSO_SEZIONE}%`);
  if (erroreSezioni) throw new Error(`Pulizia delle sezioni non riuscita: ${erroreSezioni.message}`);

  const anno = (await leggiAnni(db)).find((a) => a.stato === 'in_preparazione');
  if (!anno) return true;
  const { data: altre, error: erroreLettura } = await db.from('sezioni').select('id').eq('anno_scolastico_id', anno.id);
  if (erroreLettura) throw new Error(`Lettura delle sezioni non riuscita: ${erroreLettura.message}`);
  if (altre?.length) return false;
  const { data, error } = await db.from('anni_scolastici').delete().eq('id', anno.id).select('id');
  if (error || data?.length !== 1) {
    throw new Error(`Pulizia dell'anno in preparazione non riuscita: ${error?.message ?? 'nessuna riga eliminata'}`);
  }
  return true;
}

// --- Anno concluso (solo database locale) ---------------------------------

export function dbLocaleDisponibile(): boolean {
  return urlDbLocaleValido(process.env.SUPABASE_DB_URL_LOCALE ?? '');
}

function sqlLocale(sql: string): void {
  const url = process.env.SUPABASE_DB_URL_LOCALE ?? '';
  if (!urlDbLocaleValido(url)) throw new Error('SUPABASE_DB_URL_LOCALE deve indicare un database su questo computer.');
  try {
    execFileSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', sql], { stdio: 'pipe' });
  } catch (errore) {
    // Mai l'indirizzo nel messaggio: contiene la password del database locale.
    const dettaglio = (errore as { stderr?: Buffer }).stderr?.toString().trim() ?? 'psql non riuscito';
    throw new Error(`Preparazione dell'anno concluso non riuscita: ${dettaglio}`);
  }
}

// Anno fittizio lontano nel passato, mai usato dall'app.
const ANNO_CONCLUSO_DI_PROVA = '2001/2002';

export function eliminaAnnoConcluso(): void {
  sqlLocale(
    `delete from public.sezioni where anno_scolastico_id in
       (select id from public.anni_scolastici where nome = '${ANNO_CONCLUSO_DI_PROVA}' and stato = 'concluso');
     delete from public.anni_scolastici where nome = '${ANNO_CONCLUSO_DI_PROVA}' and stato = 'concluso';`
  );
}

// `nomeSezione` viene solo da nomeSezioneUnico (lettere, cifre e spazi).
export function creaAnnoConcluso(nomeSezione: string): { id: string; nome: string } {
  eliminaAnnoConcluso();
  const id = randomUUID();
  sqlLocale(
    `insert into public.anni_scolastici (id, nome, stato, data_inizio, data_fine)
       values ('${id}', '${ANNO_CONCLUSO_DI_PROVA}', 'concluso', '2001-09-01', '2002-06-30');
     insert into public.sezioni (nome, tipo, anno_scolastico_id) values ('${nomeSezione}', 'materna', '${id}');`
  );
  return { id, nome: ANNO_CONCLUSO_DI_PROVA };
}

// --- Selettori ------------------------------------------------------------

export function annoScelto(page: Page): Locator {
  return page.getByTestId('anno-scelto');
}

export function navigazioneAnni(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Anno scolastico' });
}

export function linkAnno(page: Page, nome: string): Locator {
  return navigazioneAnni(page).getByRole('link', { name: nome });
}

export function formCreaAnno(page: Page): Locator {
  return page.locator('form', { has: page.getByRole('button', { name: 'Crea anno' }) });
}

export function campiAnno(page: Page) {
  const form = formCreaAnno(page);
  return {
    nome: form.getByLabel('Anno scolastico', { exact: true }),
    inizio: form.getByLabel('Data di inizio', { exact: true }),
    fine: form.getByLabel('Data di fine', { exact: true }),
  };
}

// Compila e invia il form togliendo i vincoli del browser, per provare il
// controllo del server (come 05-feedback).
export async function inviaNuovoAnno(
  page: Page,
  anno: { nome: string; data_inizio: string; data_fine: string }
): Promise<void> {
  const campi = campiAnno(page);
  await formCreaAnno(page).evaluate((form) => {
    form.querySelectorAll('input:not([type="hidden"])').forEach((campo) => {
      for (const vincolo of ['required', 'min', 'max', 'pattern']) campo.removeAttribute(vincolo);
    });
  });
  await campi.nome.fill(anno.nome);
  await campi.inizio.fill(anno.data_inizio);
  await campi.fine.fill(anno.data_fine);
  await clickEAttendiAzione(page, formCreaAnno(page).getByRole('button', { name: 'Crea anno' }));
}

// Il pulsante del form sezione: "Crea" esatto, per non prendere "Crea anno".
export function pulsanteCreaSezione(page: Page): Locator {
  return formCreaSezione(page).getByRole('button', { name: 'Crea', exact: true });
}

export async function creaSezioneDaForm(page: Page, nome: string): Promise<void> {
  await page.getByPlaceholder('Nome sezione (es. Girasoli)').fill(nome);
  // Con un tipo: una sezione senza tipo accende l'allarme prezzi (specs/62).
  await campoTipoNuovaSezione(page).selectOption('materna');
  await clickEAttendiAzione(page, pulsanteCreaSezione(page));
}
