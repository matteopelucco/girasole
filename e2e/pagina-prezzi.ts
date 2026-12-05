// Selettori e2e per la sezione "Prezzi" di "Parametri di funzionamento"
// (specs/62, issue #396), per il campo "Tipo" delle sezioni (specs/50) e per
// i campi della scheda Costi del bambino (specs/55).
//
// STRUTTURA ATTESA (l'implementazione deve rispettarla).
//   * Sezione "Prezzi": ruolo "region" con nome "Prezzi", titolo h2 "Prezzi",
//     breve descrizione `data-testid="descrizione-prezzi"` (dice che i valori
//     servono solo per i bambini nuovi e non cambiano quelli esistenti), nove
//     campi di testo con le etichette di ETICHETTE_PREZZI (valore mostrato con
//     due decimali e la virgola, es. "160,00"), pulsante "Salva prezzi".
//     Dopo il salvataggio riuscito compare il testo "Prezzi salvati". Un campo
//     non valido ha aria-invalid="true" e il messaggio d'errore
//     (MESSAGGIO_IMPORTO_NON_VALIDO) in un elemento role="alert" nella sezione.
//     Un salvataggio con dati vecchi mostra in un role="alert" il testo
//     MESSAGGIO_CONCORRENZA.
//   * Campo "Tipo" nel form di creazione della sezione, su `/admin`: <select>
//     con etichetta "Tipo", name="tipo", opzioni "Nessuno" (valore iniziale,
//     value ""), "Materna" (value "materna"), "Primavera" (value "primavera").
//   * Riga di una sezione nell'elenco "Sezioni": se ha un tipo mostra il testo
//     "Materna" o "Primavera" in `data-testid="tipo-sezione"` (nessun elemento
//     se il tipo manca); un <select name="tipo"> con etichetta
//     "Tipo di <nome sezione>" e il pulsante "Salva tipo" ne permettono la
//     modifica.
//   * Scheda Costi (`/admin/bambini/[id]`): i campi prezzo sono di testo (non
//     number), con le etichette già esistenti, e mostrano due decimali con la
//     virgola ("6,00").
import type { Locator, Page } from '@playwright/test';
import { clickEAttendiAzione } from './helpers';
import type { Prezzi } from './fixture-prezzi';

export const PERCORSO_PARAMETRI = '/admin/parametri-funzionamento';

export const MESSAGGIO_IMPORTO_NON_VALIDO = 'Inserisci un importo tra 0 e 9999,99 con al massimo due decimali';
export const MESSAGGIO_CONCORRENZA = 'I prezzi sono stati modificati da un altro utente: ricarica la pagina e riprova';

export const ETICHETTE_PREZZI: Record<keyof Prezzi, string> = {
  retta_materna: 'Retta Materna (€)',
  retta_primavera: 'Retta Primavera (€)',
  buono_pasto: 'Buono pasto (€)',
  marca_da_bollo: 'Marca da bollo (€)',
  abbonamento_pre_asilo: 'Abbonamento pre-asilo (€)',
  abbonamento_post_asilo: 'Abbonamento post-asilo (€)',
  gettone_pre_asilo: 'Gettone pre-asilo (€)',
  gettone_post_asilo: 'Gettone post-asilo (€)',
  quota_iscrizione: 'Quota di iscrizione (€)',
};

// Quota di iscrizione (specs/62 ISC-01, issue #440): sotto o accanto al campo,
// `data-testid="nota-quota-iscrizione"` dice che è un importo annuale uguale per
// tutti i bambini e che 0 significa "nessuna quota di iscrizione"; il campo la
// richiama con aria-describedby (descrizione accessibile = quel testo).
export function notaQuotaIscrizione(page: Page): Locator {
  return sezionePrezzi(page).getByTestId('nota-quota-iscrizione');
}

export function sezionePrezzi(page: Page): Locator {
  return page.getByRole('region', { name: 'Prezzi', exact: true });
}

export function campoPrezzo(page: Page, campo: keyof Prezzi): Locator {
  return sezionePrezzi(page).getByLabel(ETICHETTE_PREZZI[campo], { exact: true });
}

export function pulsanteSalvaPrezzi(page: Page): Locator {
  return sezionePrezzi(page).getByRole('button', { name: 'Salva prezzi', exact: true });
}

export function erroriPrezzi(page: Page): Locator {
  return sezionePrezzi(page).locator('[role="alert"]:not(#__next-route-announcer__)');
}

export async function compilaPrezzi(page: Page, valori: Partial<Record<keyof Prezzi, string>>): Promise<void> {
  for (const [campo, valore] of Object.entries(valori)) {
    await campoPrezzo(page, campo as keyof Prezzi).fill(valore);
  }
}

export async function salvaPrezzi(page: Page): Promise<void> {
  await clickEAttendiAzione(page, pulsanteSalvaPrezzi(page));
}

// --- Tipo della sezione su /admin -----------------------------------------

// Il form di creazione sezione è l'unico con un campo "Nome sezione".
export function formCreaSezione(page: Page): Locator {
  return page.locator('form', { has: page.getByPlaceholder('Nome sezione (es. Girasoli)') });
}

export function campoTipoNuovaSezione(page: Page): Locator {
  return formCreaSezione(page).getByLabel('Tipo', { exact: true });
}

export function tipoSezioneInElenco(riga: Locator): Locator {
  return riga.getByTestId('tipo-sezione');
}

export function campoTipoRiga(riga: Locator, nomeSezione: string): Locator {
  return riga.getByLabel(`Tipo di ${nomeSezione}`, { exact: true });
}

// --- Scheda Costi del bambino ---------------------------------------------

export const ETICHETTE_COSTI = {
  retta: 'Prezzo retta mensile (€)',
  buonoPasto: 'Prezzo buono pasto (€)',
  marcaDaBollo: 'Prezzo marca da bollo (€)',
  preAsilo: 'Prezzo pre-asilo (€)',
  postAsilo: 'Prezzo post-asilo (€)',
  gettonePreAsilo: 'Prezzo gettone pre-asilo (€)',
  gettonePostAsilo: 'Prezzo gettone post-asilo (€)',
} as const;

// STRUTTURA ATTESA della scheda (specs/55, COS-07..COS-10, issue #398).
//   * Sei sezioni, in quest'ordine, ciascuna un <section aria-labelledby> con un
//     <h2> (ruolo "region" col nome del titolo): TITOLI_SEZIONI_SCHEDA.
//   * "Retta e pasti": ETICHETTE_COSTI.retta / buonoPasto / marcaDaBollo.
//   * "Pre-asilo": casella ETICHETTA_ABBONAMENTO_PRE, ETICHETTE_COSTI.preAsilo
//     (prezzo dell'abbonamento) e ETICHETTE_COSTI.gettonePreAsilo; "Post-asilo"
//     lo stesso con ETICHETTA_ABBONAMENTO_POST, postAsilo, gettonePostAsilo.
//   * "Comunicazioni": campo "Email promemoria retta".
//   * UN solo form per le sezioni "Retta e pasti", "Pre-asilo", "Post-asilo" e
//     "Comunicazioni", con UN solo pulsante di nome esatto "Salva" (non più
//     "Salva costi", rinominato); sotto, "Ultimo salvataggio: ..." come prima.
//   * Anagrafica: campi Nome e Cognome (placeholder), select "Sezione",
//     pulsante "Salva modifiche" e pulsante "Disattiva bambino"/"Riattiva
//     bambino" (l'attivo); nessuna sezione "Costi".
export const TITOLI_SEZIONI_SCHEDA = [
  'Anagrafica',
  'Retta e pasti',
  'Pre-asilo',
  'Post-asilo',
  'Comunicazioni',
  'Crediti e debiti',
] as const;

export const ETICHETTA_ABBONAMENTO_PRE = 'Abbonamento mensile pre-asilo';
export const ETICHETTA_ABBONAMENTO_POST = 'Abbonamento mensile post-asilo';

export function sezioneScheda(page: Page, titolo: (typeof TITOLI_SEZIONI_SCHEDA)[number]): Locator {
  return page.getByRole('region', { name: titolo, exact: true });
}

export function pulsanteSalvaCosti(page: Page): Locator {
  return page.getByRole('button', { name: 'Salva', exact: true });
}

export function formCosti(page: Page): Locator {
  return page.locator('form', { has: pulsanteSalvaCosti(page) });
}

// Avviso COS-06 accanto alla retta vuota: NON è un errore, quindi niente
// role="alert" (altrimenti `alertApp` lo vedrebbe); `data-testid="avviso-retta-vuota"`
// dentro il form dei costi, collegato al campo retta con aria-describedby.
export const TESTO_AVVISO_RETTA_VUOTA = 'Retta non impostata: se salvi senza compilarla vale 0 €.';

export function avvisoRettaVuota(page: Page): Locator {
  return formCosti(page).getByTestId('avviso-retta-vuota');
}

// Crea un bambino dal form su `/admin` e attende che compaia nell'elenco.
// `nomeSezione` = null: nessuna sezione scelta. Il form mostra le sezioni per
// nome (stesso testo dell'<option>), quindi basta il nome unico della sezione.
export async function creaBambinoDaForm(page: Page, cognome: string, nomeSezione: string | null): Promise<void> {
  await page.goto('/admin');
  await page.getByPlaceholder('Nome', { exact: true }).fill('Prezzi');
  await page.getByPlaceholder('Cognome').fill(cognome);
  await page.getByLabel('Data di nascita').fill('2021-04-04');
  await page.getByLabel('Sesso').selectOption('F');
  if (nomeSezione !== null) {
    await page
      .locator('form', { has: page.getByRole('button', { name: 'Aggiungi bambino' }) })
      .locator('select[name="sezione_id"]')
      .selectOption({ label: nomeSezione });
  }
  await clickEAttendiAzione(page, page.getByRole('button', { name: 'Aggiungi bambino' }));
  await page.getByRole('link', { name: new RegExp(cognome) }).waitFor({ timeout: 20_000 });
}

// --- Avviso A: il gettone costa più dell'abbonamento (COS-13, PRZ-11; issue #414) --
//
// STRUTTURA ATTESA (l'implementazione deve rispettarla), nella scheda del bambino
// (dentro il form dei costi) e nella sezione "Prezzi":
//   * accanto al campo del gettone, SOLO se gettone > abbonamento della stessa voce
//     (strettamente), un elemento `data-testid="avviso-gettone-pre-asilo"` /
//     `"avviso-gettone-post-asilo"` con il testo TESTO_AVVISO_GETTONE (non role="alert",
//     non un errore); il campo del gettone ha `aria-describedby` che lo richiama
//     (descrizione accessibile = quel testo) e NON ha aria-invalid;
//   * il colore rosso tenue del campo non si controlla (solo testo e descrizione).
export const TESTO_AVVISO_GETTONE = {
  pre: "Il gettone costa più dell'abbonamento pre-asilo",
  post: "Il gettone costa più dell'abbonamento post-asilo",
} as const;

export function avvisoGettone(contenitore: Locator, voce: 'pre' | 'post'): Locator {
  return contenitore.getByTestId(`avviso-gettone-${voce}-asilo`);
}

// --- Allarme "Prezzi o tipi di sezione da completare" (specs/07, issue #397) --
//
// STRUTTURA ATTESA (l'implementazione deve rispettarla).
//   * Pagina Allarmi (`/dashboard/allarmi`): un <li> dell'elenco con <h3>
//     "Prezzi o tipi di sezione da completare"; dentro, un listitem per ogni
//     prezzo mancante (nome senza "(€)", es. "Retta Materna") e uno per ogni
//     sezione senza tipo (il suo nome), ciascuna con un link a `/admin`. Il
//     link a `/admin/parametri-funzionamento` c'è solo se manca un prezzo.
//   * Dashboard: stesso contenuto in un banner `role="alert"` con lo stesso
//     titolo.
//   * Controllo del cron: chiave `prezzi-sezioni` in `controlli`.
//   * `/admin`, vicino al form di creazione del bambino:
//     `data-testid="avviso-prezzi-incompleti"` (non role="alert"), con il nome
//     delle sezioni senza tipo e, solo se manca un prezzo, il link a Prezzi.
export const TITOLO_ALLARME_PREZZI = 'Prezzi o tipi di sezione da completare';
export const CHIAVE_CONTROLLO_PREZZI = 'prezzi-sezioni';

export function allarmePrezziPagina(page: Page): Locator {
  return page.locator('main section ul > li:has(h3)').filter({ hasText: TITOLO_ALLARME_PREZZI });
}

export function bannerPrezzi(page: Page): Locator {
  return page.getByRole('alert').filter({ hasText: TITOLO_ALLARME_PREZZI });
}

export function avvisoPrezziInAdmin(page: Page): Locator {
  return page.getByTestId('avviso-prezzi-incompleti');
}

export function linkAPrezzi(contenitore: Locator): Locator {
  return contenitore.locator(`a[href="${PERCORSO_PARAMETRI}"]`);
}

export function linkASezioniEBambini(contenitore: Locator): Locator {
  return contenitore.locator('a[href="/admin"]');
}
