// Helper e2e per il promemoria della quota di iscrizione nella mail delle rette
// (specs/56 ISC-23..ISC-36, issue #442; registrazione della quota in specs/60).
//
// Attesi dall'implementazione (nomi da rispettare):
//   * "Modello email" (`/admin/rette/template`): campo con etichetta "Testo del
//     promemoria iscrizione"; segnaposto elencati: `{{promemoria_iscrizione}}`,
//     `{{importo_iscrizione}}`, `{{anno_scolastico}}`;
//   * tabella `impostazioni_email_retta`: colonna `testo_promemoria_iscrizione`
//     (text not null, default = TESTO_PREDEFINITO_ISCRIZIONE);
//   * tabella `comunicazioni_retta`: colonne `promemoria_iscrizione_incluso`
//     (boolean not null default false) e `importo_iscrizione_promemoria`
//     (numeric(6,2), null se non incluso);
//   * riga "da inviare" in "Rette": indicatore con `data-testid="iscrizione-da-pagare"`,
//     testo "Iscrizione da pagare" e link "Registra" verso
//     `/admin/pagamenti-bambino?bambino=<id>&anno=<anno di inizio>`;
//   * sopra la tabella: riepilogo con `data-testid="riepilogo-iscrizione-da-pagare"`
//     (non un link, non un allarme), testo "N bambini con iscrizione da pagare: la
//     mail conterrà il promemoria" ("1 bambino ..." al singolare); assente con 0.
//
// ATTENZIONE. Il prezzo `quota_iscrizione` e il modello email sono UNA riga per
// tutto l'asilo: `conImpostazioniIscrizione` li imposta e li rimette com'erano
// anche se il test fallisce. I file che li toccano devono girare in sequenza
// (playwright.config.ts, progetto 'chromium-prezzi').
import type { Locator, Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { annoScolasticoDelMese, etichettaAnnoScolastico } from '../lib/pagamentiBambino';
import type { BambinoFixture } from './fixture-bambino';
import { creaBambinoFixture, eliminaBambinoFixture } from './fixture-bambino';
import { ripristinaPrezzi, salvaPrezziOriginali, scriviPrezzi } from './fixture-prezzi';
import { impostaCostiGettoni, meseCorrenteRoma } from './pagina-gettoni-retta';
import { inserisciQuota, type CampiQuota } from './pagina-pagamenti-bambino';

export const TESTO_PREDEFINITO_ISCRIZIONE =
  'Promemoria iscrizione {{anno_scolastico}}: la quota di iscrizione di € {{importo_iscrizione}} (comprensiva di marca da bollo) non risulta ancora pagata. Va versata con un bonifico singolo, non cumulato con altre rette o pagamenti. Se hai già pagato, ignora questo messaggio.';

export const FRASE_BONIFICO_SINGOLO = 'bonifico singolo, non cumulato con altre rette o pagamenti';

// Testi unici usati nei test: si riconoscono nell'anteprima.
export const MARCATORE_PROMEMORIA = 'E2E-PROMEMORIA';
export const CORPO_CON_PROMEMORIA = 'Prima.\n\n{{promemoria_iscrizione}}\n\nTotale: {{totale}}\n\nDopo.';
export const TESTO_CON_MARCATORE = `Iscrizione {{anno_scolastico}} di € {{importo_iscrizione}} ${MARCATORE_PROMEMORIA}`;

// Luglio e agosto non hanno retta né promemoria (ISC-25, ISC-35): i test che
// hanno bisogno del promemoria si saltano in quei mesi.
export function meseSenzaRetta(): boolean {
  const mese = Number(meseCorrenteRoma().slice(5, 7));
  return mese === 7 || mese === 8;
}

// Anno di inizio e etichetta ("2026/2027") dell'anno scolastico del mese corrente.
export function annoInizioCorrente(): number {
  return annoScolasticoDelMese(meseCorrenteRoma());
}
export function etichettaAnnoCorrente(): string {
  return etichettaAnnoScolastico(annoInizioCorrente());
}

type ModelloRetta = { oggetto: string; corpo: string; testo_promemoria_iscrizione?: string };

// Imposta modello email e prezzo della quota per la durata di `fn`, poi rimette
// com'erano (anche se `fn` fallisce). `corpo`/`testo` omessi = non si toccano.
export async function conImpostazioniIscrizione(
  db: SupabaseClient,
  impostazioni: { corpo?: string; testo?: string; quota?: number },
  fn: () => Promise<void>
): Promise<void> {
  const prezzi = await salvaPrezziOriginali(db);
  const { data: modello, error } = await db.from('impostazioni_email_retta').select('*').eq('id', true).single();
  if (error || !modello) throw new Error(`Lettura del modello email non riuscita: ${error?.message ?? 'nessuna riga'}`);
  const originale = modello as ModelloRetta;
  try {
    if (impostazioni.quota !== undefined) await scriviPrezzi(db, { quota_iscrizione: impostazioni.quota });
    const modifiche: Record<string, string> = {};
    if (impostazioni.corpo !== undefined) modifiche.corpo = impostazioni.corpo;
    if (impostazioni.testo !== undefined) modifiche.testo_promemoria_iscrizione = impostazioni.testo;
    if (Object.keys(modifiche).length > 0) {
      const { data, error: errScrittura } = await db
        .from('impostazioni_email_retta')
        .update({ ...modifiche, updated_at: new Date().toISOString() })
        .eq('id', true)
        .select('id');
      if (errScrittura || !data || data.length !== 1) {
        throw new Error(`Scrittura del modello email non riuscita: ${errScrittura?.message ?? 'nessuna riga'}`);
      }
    }
    await fn();
  } finally {
    await ripristinaPrezzi(db, prezzi);
    await db
      .from('impostazioni_email_retta')
      .update({
        corpo: originale.corpo,
        testo_promemoria_iscrizione: originale.testo_promemoria_iscrizione,
        updated_at: new Date().toISOString(),
      })
      .eq('id', true);
  }
}

// Un bambino comunicabile (costi ed email) per ogni voce di `quote`: `null` =
// nessuna registrazione della quota, altrimenti la registrazione dell'anno
// corrente con quei campi. Cancella i bambini alla fine.
export async function conBambiniComunicabili(
  db: SupabaseClient,
  quote: (CampiQuota | null)[],
  fn: (bambini: BambinoFixture[]) => Promise<void>
): Promise<void> {
  const bambini: BambinoFixture[] = [];
  try {
    for (const quota of quote) {
      const bambino = await creaBambinoFixture(db);
      bambini.push(bambino);
      await impostaCostiGettoni(db, bambino);
      if (quota) await inserisciQuota(db, bambino, annoInizioCorrente(), quota);
    }
    await fn(bambini);
  } finally {
    for (const bambino of bambini) await eliminaBambinoFixture(db, bambino.id);
  }
}

export type LogPromemoria = {
  promemoria_iscrizione_incluso: boolean;
  importo_iscrizione_promemoria: string | number | null;
  totale: string | number;
};

// Riga del log della comunicazione del mese corrente di un bambino.
export async function leggiLogPromemoria(db: SupabaseClient, bambino: BambinoFixture): Promise<LogPromemoria> {
  const { data, error } = await db
    .from('comunicazioni_retta')
    .select('promemoria_iscrizione_incluso, importo_iscrizione_promemoria, totale')
    .eq('bambino_id', bambino.id)
    .eq('mese', meseCorrenteRoma())
    .single();
  if (error || !data) throw new Error(`Lettura del log della comunicazione non riuscita: ${error?.message ?? 'nessuna riga'}`);
  return data as LogPromemoria;
}

// --- Selettori ----------------------------------------------------------

export function campoTestoPromemoria(page: Page): Locator {
  return page.getByLabel('Testo del promemoria iscrizione');
}

export function indicatoreIscrizione(riga: Locator): Locator {
  return riga.getByTestId('iscrizione-da-pagare');
}

export function riepilogoIscrizione(page: Page): Locator {
  return page.getByTestId('riepilogo-iscrizione-da-pagare');
}

// Numero di indicatori "Iscrizione da pagare" in tutta la pagina.
export async function contaIndicatori(page: Page): Promise<number> {
  return page.getByTestId('iscrizione-da-pagare').count();
}

// Testo del corpo in anteprima, per confrontare l'ordine delle parti.
export async function testoAnteprima(popup: Locator): Promise<string> {
  return popup.innerText();
}
