// Requisito: specs/56 - comunicazione-retta-mensile.md
//
// ATTENZIONE: questi test creano davvero bambini sul progetto Supabase
// di test (stesso pattern di 55-costi-bambino.spec.ts). Il test "inviare
// le comunicazioni con un click" invia davvero un'email via Resend
// (solo se RESEND_API_KEY è configurata) oppure la simula (EMAIL_DRY_RUN,
// come nella CI: nessuna mail parte, `emailDisponibile()` in ./helpers) e scrive un record immutabile in
// comunicazioni_retta: usa un indirizzo di dominio "example.com", mai
// un indirizzo reale.
import { test, expect } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { modalitaInvioEmail } from '../lib/email';
import { accediComeAdminDb, creaBambinoFixture, eliminaBambinoFixture, type BambinoFixture } from './fixture-bambino';
import { inserisciRettaInviata } from './pagina-gettone';
import {
  TESTO_AVVISO_GETTONI,
  apriAnteprima,
  avvisoGettoniRette,
  campoCostiExtra,
  campoGettoni,
  campoNotaExtra,
  conguaglioPasti,
  costoAsilo,
  importoGettoniInviato,
  impostaCostiGettoni,
  inserisciChiusura,
  inserisciPastiMesePrecedente,
  inserisciPresenzeMesePrecedente,
  inserisciRettaConGettoni,
  meseCorrenteRoma,
  mesePrecedenteRoma,
  numeroGettoni,
  pastiNonUsufruiti,
  primiGiorniFeriali,
  rigaRette,
  totaleRiga,
} from './pagina-gettoni-retta';
import { leggiPrezzi } from './fixture-prezzi';
import { annoScolasticoDi, inserisciQuota, misureScorrimento } from './pagina-pagamenti-bambino';
import {
  CORPO_CON_PROMEMORIA,
  FRASE_BONIFICO_SINGOLO,
  MARCATORE_PROMEMORIA,
  TESTO_CON_MARCATORE,
  annoInizioCorrente,
  campoTestoPromemoria,
  conBambiniComunicabili,
  conImpostazioniIscrizione,
  contaIndicatori,
  etichettaAnnoCorrente,
  indicatoreIscrizione,
  leggiLogPromemoria,
  meseSenzaRetta,
  riepilogoIscrizione,
  testoAnteprima,
} from './pagina-iscrizione-retta';
import {
  emailDisponibile,
  formCreaBambino,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  statoAutenticazione,
  clickEAttendiAzione,
  verificaFocusTrattenuto,
} from './helpers';

test.describe('56 — Comunicazione retta mensile', () => {
  // "Invia comunicazioni" agisce su TUTTI i bambini attivi idonei del
  // mese corrente (specs/56), non solo su quello creato dal singolo
  // test: con l'esecuzione parallela di default (playwright.config.ts,
  // fullyParallel) un invio scattato da un test potrebbe intercettare
  // anche il bambino "in attesa" creato da un altro test ancora in
  // corso. Esecuzione seriale per evitare l'interferenza (stesso
  // pattern di 06-controllo-consistenza.spec.ts).
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: statoAutenticazione('admin') });

  test.beforeEach(async ({ page }) => {
    test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
  });

  async function creaBambinoConCosti(
    page: import('@playwright/test').Page,
    opzioni: { nome?: string; email?: string; prezzoMensile?: string; prezzoBuonoPasto?: string } = {}
  ) {
    const cognome = `E2eComRetta${Date.now()}${Math.floor(Math.random() * 1000)}`;
    await page.goto('/admin');
    const form = formCreaBambino(page);
    await page.getByPlaceholder('Nome', { exact: true }).fill(opzioni.nome ?? 'ComRetta');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-06-06');
    await page.getByLabel('Sesso').selectOption('F');
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();

    const link = page.getByRole('link', { name: new RegExp(cognome) });
    await expect(link).toBeVisible({ timeout: 20_000 });
    await link.click();
    await page.waitForURL(/\/admin\/bambini\/.+/);

    if (opzioni.prezzoMensile || opzioni.prezzoBuonoPasto || opzioni.email) {
      await page.getByLabel('Prezzo retta mensile (€)').fill(opzioni.prezzoMensile ?? '0');
      await page.getByLabel('Prezzo buono pasto (€)').fill(opzioni.prezzoBuonoPasto ?? '0');
      if (opzioni.email) await page.getByLabel('Email promemoria retta').fill(opzioni.email);
      // I campi mostrano già i valori digitati: prima di navigare altrove
      // aspetto la fine della Server Action, o il goto la annullerebbe (#70).
      await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva', exact: true }));
      await expect(page.getByLabel('Prezzo retta mensile (€)')).toHaveValue(
        opzioni.prezzoMensile ?? '0',
        { timeout: 20_000 }
      );
    }

    return cognome;
  }

  test('tabella di revisione della comunicazione del mese corrente + accessibilità', async ({ page }) => {
    await page.goto('/admin/rette');
    await expect(page.getByRole('heading', { name: /Rette —/ })).toBeVisible();
    // Ogni sezione ha la sua tabella con le stesse colonne (specs/56,
    // "i bambini sono raggruppati per sezione"): più di un'intestazione
    // può ripetere lo stesso nome colonna, .first() basta a verificare
    // che la colonna esista.
    await expect(page.getByRole('columnheader', { name: 'Retta' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Pasti mese corrente' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Conguaglio pasti mese precedente' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Marca da bollo' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Pre-asilo' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Post-asilo' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Gettoni pre-asilo', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Gettoni post-asilo', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Costi extra' }).first()).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Totale' }).first()).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  test('non si può navigare a un mese futuro', async ({ page }) => {
    await page.goto('/admin/rette');
    await expect(page.getByRole('link', { name: 'Mese successivo' })).toHaveCount(0);
  });

  test('navigare a un mese passato mostra una revisione di sola lettura', async ({ page }) => {
    await page.goto('/admin/rette');
    const titoloMeseCorrente = await page.getByRole('heading', { name: /Rette —/ }).textContent();

    await page.getByRole('link', { name: 'Mese precedente' }).click();
    await expect(page.getByRole('heading', { name: /Rette —/ })).not.toHaveText(titoloMeseCorrente ?? '');

    // Vista di sola lettura: niente pulsante di invio né campi da compilare.
    await expect(page.getByRole('button', { name: 'Invia comunicazioni' })).toHaveCount(0);
    await expect(page.locator('input[type="number"]')).toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);

    // Tornando avanti (freccia "→") si torna al mese corrente interattivo.
    await page.getByRole('link', { name: 'Mese successivo' }).click();
    await expect(page.getByRole('heading', { name: /Rette —/ })).toHaveText(titoloMeseCorrente ?? '');
    await expect(page.getByRole('button', { name: 'Invia comunicazioni' })).toBeVisible();
  });

  test('un mese passato senza nessuna comunicazione inviata mostra un messaggio', async ({ page }) => {
    // Un mese lontano nel passato, prima che il sistema esistesse: nessuna
    // comunicazione può esserci mai stata.
    await page.goto('/admin/rette?mese=2020-01');
    await expect(page.getByText('Nessuna comunicazione inviata in questo mese.')).toBeVisible();
  });

  test('un bambino senza costi o email configurati mostra un avviso invece dei campi', async ({ page }) => {
    const cognome = `E2eComRettaMancante${Date.now()}`;
    await page.goto('/admin');
    const form = formCreaBambino(page);
    await page.getByPlaceholder('Nome', { exact: true }).fill('Mancante');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-07-07');
    await page.getByLabel('Sesso').selectOption('F');
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();
    await expect(page.getByText(cognome, { exact: false })).toBeVisible({ timeout: 20_000 });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga.getByText('Costi o email non configurati', { exact: false })).toBeVisible();
  });

  test('un bambino senza sezione compare nella tabella "Senza sezione"', async ({ page }) => {
    const cognome = `E2eComRettaSenzaSezione${Date.now()}`;
    await page.goto('/admin');
    await page.getByPlaceholder('Nome', { exact: true }).fill('SenzaSezione');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-08-08');
    await page.getByLabel('Sesso').selectOption('F');
    // Il form di creazione bambino lascia "Nessuna sezione" di default.
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();
    await expect(page.getByText(cognome, { exact: false })).toBeVisible({ timeout: 20_000 });

    await page.goto('/admin/rette');
    const titolo = page.getByRole('heading', { name: 'Senza sezione' });
    await expect(titolo).toBeVisible();
    // La riga del bambino sta nella tabella subito sotto quel titolo
    // (fratello successivo nel markup — components/../page.tsx,
    // TabellaSezione), non in una tabella di un'altra sezione.
    const tabellaSezione = titolo.locator('xpath=following-sibling::div[1]');
    await expect(tabellaSezione.locator('tr', { hasText: cognome })).toBeVisible();
  });

  test('un bambino con una sezione assegnata compare sotto il titolo della sua sezione', async ({ page }) => {
    await page.goto('/admin');
    const selectSezione = page.getByLabel('Sezione', { exact: true });
    const opzioni = selectSezione.locator('option');
    test.skip((await opzioni.count()) < 2, 'nessuna sezione configurata sul progetto di test');
    const nomeSezione = await opzioni.nth(1).textContent();

    const cognome = `E2eComRettaConSezione${Date.now()}`;
    await page.getByPlaceholder('Nome', { exact: true }).fill('ConSezione');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-09-09');
    await page.getByLabel('Sesso').selectOption('F');
    await selectSezione.selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();
    await expect(page.getByText(cognome, { exact: false })).toBeVisible({ timeout: 20_000 });

    await page.goto('/admin/rette');
    const titolo = page.getByRole('heading', { name: nomeSezione ?? '', exact: true });
    await expect(titolo).toBeVisible();
    const tabellaSezione = titolo.locator('xpath=following-sibling::div[1]');
    await expect(tabellaSezione.locator('tr', { hasText: cognome })).toBeVisible();
  });

  test('il costo pasti mostrato è proporzionale ai giorni di apertura del mese', async ({ page }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-${Date.now()}@example.com`,
      prezzoMensile: '250',
      prezzoBuonoPasto: '5',
    });

    await page.goto('/admin/rette');
    const testoIntestazione = await page.getByText(/Giorni di apertura stimati questo mese: \d+/).textContent();
    const giorniApertura = Number(testoIntestazione?.match(/(\d+)/)?.[1]);
    expect(giorniApertura).toBeGreaterThan(0);

    // Testo di sola lettura (specs/56, "retta, marca da bollo, costo
    // pasti e credito/debito non sono modificabili dalla tabella"):
    // confronto l'importo formattato in euro, come già per Retta/Marca
    // da bollo.
    const importoAtteso = (giorniApertura * 5).toLocaleString('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga).toContainText(importoAtteso);
    await expect(riga.getByLabel(new RegExp(`Costo pasti per.*${cognome}`))).toHaveCount(0);
  });

  test('il conguaglio pasti è la differenza tra pasti potenziali ed effettivi del mese precedente', async ({ page }) => {
    // Il calcolo completo (potenziali − effettivi, zero se uguali, mai
    // un addebito) è coperto da unit test puri in
    // lib/comunicazioneRetta.test.ts — qui verifichiamo solo il
    // collegamento con i dati: un bambino nuovo, senza nessun pasto "Sì"
    // il mese precedente, ha come conguaglio l'intero importo dei pasti
    // potenziali indicati nell'intestazione.
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '5',
    });

    await page.goto('/admin/rette');
    const testoIntestazione = await page.getByText(/Pasti potenziali del mese precedente \(giorni di apertura\): \d+/).textContent();
    const pastiPotenziali = Number(testoIntestazione?.match(/apertura\): (\d+)/)?.[1]);
    expect(pastiPotenziali).toBeGreaterThan(0);

    const riga = page.locator('tr', { hasText: cognome });
    // Dal #414 il conguaglio è testo (RET-14), non un campo.
    await expect(riga.getByLabel(new RegExp(`Conguaglio pasti mese precedente per.*${cognome}`))).toHaveCount(0);
    const atteso = (-pastiPotenziali * 5).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    await expect(conguaglioPasti(riga)).toContainText(atteso);
  });

  test("l'email a cui verrà inviata la comunicazione compare sotto il nome del bambino", async ({ page }) => {
    const email = `e2e-retta-email-${Date.now()}@example.com`;
    const cognome = await creaBambinoConCosti(page, { email, prezzoMensile: '100', prezzoBuonoPasto: '0' });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga).toContainText(`(${email})`);
  });

  test('inserire un costo extra lo somma al totale mostrato', async ({ page }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`)).fill('15');

    // L'aggiornamento dal vivo del totale è in RET-17; l'effetto sul totale
    // inviato è verificato dopo l'invio nel test successivo.
    await expect(riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`))).toHaveValue('15');
  });

  test('la nota del costo extra è disponibile nella mail tramite {{note_costi_extra}}', async ({ page }) => {
    // Configura il template perché includa il nuovo placeholder — un
    // modello preesistente non lo contiene finché l'admin non lo
    // aggiunge a mano (specs/56, stesso pattern già usato per
    // {{marca_da_bollo}}).
    await page.goto('/admin/rette/template');
    const corpoUnico = `Nota costo extra: [{{note_costi_extra}}] — E2E ${Date.now()}`;
    await page.getByLabel('Corpo').fill(corpoUnico);
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva modello' }));
    await expect(page.getByLabel('Corpo')).toHaveValue(corpoUnico, { timeout: 20_000 });

    const cognomeConNota = await creaBambinoConCosti(page, {
      email: `e2e-retta-nota-${Date.now()}@example.com`,
      prezzoMensile: '100',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const rigaConNota = page.locator('tr', { hasText: cognomeConNota });
    await rigaConNota.getByLabel(new RegExp(`Nota costi extra per.*${cognomeConNota}`)).fill('Uscita didattica');
    await rigaConNota.getByRole('button', { name: 'Invia comunicazione' }).click();

    const popupConNota = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognomeConNota}`) });
    await expect(popupConNota).toContainText('Nota costo extra: [Uscita didattica]');
    await popupConNota.getByRole('button', { name: 'Annulla' }).click();

    // Senza nota scritta, il placeholder diventa una stringa vuota, non
    // "undefined"/"null".
    const cognomeSenzaNota = await creaBambinoConCosti(page, {
      email: `e2e-retta-senza-nota-${Date.now()}@example.com`,
      prezzoMensile: '100',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const rigaSenzaNota = page.locator('tr', { hasText: cognomeSenzaNota });
    await rigaSenzaNota.getByRole('button', { name: 'Invia comunicazione' }).click();

    const popupSenzaNota = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognomeSenzaNota}`) });
    await expect(popupSenzaNota).toContainText('Nota costo extra: []');
    await expect(popupSenzaNota).not.toContainText('undefined');
    // Parola intera: 'null' come sottostringa c'è nel pulsante "Annulla".
    await expect(popupSenzaNota).not.toContainText(/\bnull\b/);
  });

  test('inviare le comunicazioni con un click registra il log e mostra "Inviata"', async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-invio-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`)).fill('10');
    await riga.getByLabel(new RegExp(`Nota costi extra per.*${cognome}`)).fill('Materiale didattico');

    page.once('dialog', (dialog) => dialog.accept());
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Invia comunicazioni' }));
    await page.reload();

    const rigaInviata = page.locator('tr', { hasText: cognome });
    await expect(rigaInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // 200 retta + 10 extra + 2 marca da bollo (valore predefinito, non toccato dal test), 0 pasti.
    await expect(rigaInviata).toContainText('212,00');
    await expect(rigaInviata).toContainText('Materiale didattico');
  });

  test('Invia comunicazione su una riga apre un\'anteprima con destinatario, oggetto e corpo', async ({ page }) => {
    const email = `e2e-retta-anteprima-${Date.now()}@example.com`;
    const cognome = await creaBambinoConCosti(page, {
      email,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();

    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await expect(popup).toBeVisible();
    await expect(popup).toContainText(email);
    await expect(popup.getByRole('button', { name: 'Conferma invio' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  // Finestre di dialogo (components/ui/finestra.tsx, issue #342): Esc,
  // focus trattenuto e focus restituito, sull'anteprima della comunicazione
  // singola. Nessuna email parte: si chiude sempre l'anteprima.
  async function apriAnteprimaRiga(page: import('@playwright/test').Page, etichetta: string) {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-${etichetta}-${Date.now()}@example.com`,
      prezzoMensile: '100',
      prezzoBuonoPasto: '0',
    });
    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    const apri = riga.getByRole('button', { name: 'Invia comunicazione' });
    await apri.click();
    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await expect(popup).toBeVisible();
    return { riga, apri, popup };
  }

  test("Esc chiude l'anteprima della comunicazione singola senza inviare nulla", async ({ page }) => {
    const { riga, popup } = await apriAnteprimaRiga(page, 'esc');
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(riga.getByRole('button', { name: 'Invia comunicazione' })).toBeVisible();
    await expect(riga.getByText(/Inviata il/)).toHaveCount(0);
  });

  test("l'anteprima della comunicazione singola trattiene il focus", async ({ page }) => {
    const { popup } = await apriAnteprimaRiga(page, 'tab');
    await verificaFocusTrattenuto(page, popup);
  });

  test('chiudendo l\'anteprima il focus torna a "Invia comunicazione"', async ({ page }) => {
    const { apri, popup } = await apriAnteprimaRiga(page, 'focus');
    await popup.getByRole('button', { name: 'Annulla' }).click();
    await expect(popup).toHaveCount(0);
    await expect(apri).toBeFocused();

    await apri.click();
    await expect(popup).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(apri).toBeFocused();
  });

  test("il markup nel nome del bambino è mostrato come testo nell'anteprima", async ({ page }) => {
    // Nessuna email viene inviata: l'anteprima non conferma nulla. Il corpo
    // HTML della mail vera (stessa regola: testo escapato) è coperto dai
    // test unit di corpoEmailHtmlRetta (lib/comunicazioneRetta.test.ts).
    const nomeConMarkup = '<b>Marco</b> & "Co"';
    const cognome = await creaBambinoConCosti(page, {
      nome: nomeConMarkup,
      email: `e2e-retta-markup-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();

    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await expect(popup).toBeVisible();
    await expect(popup.getByRole('heading')).toContainText(`${nomeConMarkup} ${cognome}`);
    await expect(popup.locator('b')).toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);
  });

  test("annullare l'anteprima non invia nulla", async ({ page }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-anteprima-annulla-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();

    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await expect(popup).toBeVisible();
    await popup.getByRole('button', { name: 'Annulla' }).click();
    await expect(popup).toHaveCount(0);

    // Nessun invio: il bambino resta "da inviare", con i suoi campi.
    await expect(riga.getByText(/Inviata il/)).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`))).toBeVisible();
  });

  test("confermare l'anteprima invia la comunicazione al solo bambino scelto", async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognomeA = await creaBambinoConCosti(page, {
      email: `e2e-retta-singolo-a-${Date.now()}@example.com`,
      prezzoMensile: '130',
      prezzoBuonoPasto: '0',
    });
    const cognomeB = await creaBambinoConCosti(page, {
      email: `e2e-retta-singolo-b-${Date.now()}@example.com`,
      prezzoMensile: '140',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const rigaA = page.locator('tr', { hasText: cognomeA });
    await rigaA.getByRole('button', { name: 'Invia comunicazione' }).click();
    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognomeA}`) });
    await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma invio' }));
    await page.reload();

    // Solo il bambino scelto (A) risulta comunicato; l'altro (B) no.
    const rigaAInviata = page.locator('tr', { hasText: cognomeA });
    await expect(rigaAInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // 130 retta + 2 marca da bollo (default), 0 pasti/extra.
    await expect(rigaAInviata).toContainText('132,00');

    const rigaBAncoraDaInviare = page.locator('tr', { hasText: cognomeB });
    await expect(rigaBAncoraDaInviare.getByText(/Inviata il/)).toHaveCount(0);
    await expect(rigaBAncoraDaInviare.getByRole('button', { name: 'Invia comunicazione' })).toBeVisible();
  });

  // Questo percorso non passa dall'invio: la riga risulta "Inviata" anche
  // quando la posta non è raggiungibile. Con l'invio simulato (CI) il test
  // passa comunque, quindi non distingue le due strade: che qui non si chiami
  // la posta lo garantisce il codice dell'azione, non questo test.
  test('"Conferma senza inviare" registra la comunicazione senza spedire email', async ({ page }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-senza-invio-${Date.now()}@example.com`,
      prezzoMensile: '120',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();
    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await expect(popup.getByRole('button', { name: 'Conferma senza inviare' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
    await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
    await page.reload();

    const rigaInviata = page.locator('tr', { hasText: cognome });
    await expect(rigaInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // 120 retta + 2 marca da bollo (default), 0 pasti/extra.
    await expect(rigaInviata).toContainText('122,00');
  });

  // Il Reply-To non è osservabile dall'interfaccia: il payload è verificato
  // dal test unit lib/email.test.ts. Qui si controlla solo che l'invio con
  // reply_to vada a buon fine (Resend rifiuta un payload non valido).
  test("una risposta dei genitori arriva all'asilo, non al mittente tecnico (Reply-To)", async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-replyto-${Date.now()}@example.com`,
      prezzoMensile: '120',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();
    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma invio' }));
    await page.reload();

    await expect(page.locator('tr', { hasText: cognome }).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
  });

  // Specs/56, "invio email simulato nei test": con EMAIL_DRY_RUN (la CI) e
  // senza chiave Resend l'invio riesce senza posta. Il fatto che non parta
  // nessuna richiesta e che i log non riportino dati personali non si vede da
  // Playwright: è coperto da lib/email.test.ts (modalitaInvioEmail).
  test("l'invio simulato (EMAIL_DRY_RUN) registra la comunicazione come inviata, senza chiave Resend", async ({ page }) => {
    test.skip(!modalitaInvioEmail(process.env).simulato, 'richiede EMAIL_DRY_RUN attiva');
    test.skip(!!process.env.RESEND_API_KEY, "con RESEND_API_KEY l'invio sarebbe vero, non simulato");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-simulato-${Date.now()}@example.com`,
      prezzoMensile: '110',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await riga.getByRole('button', { name: 'Invia comunicazione' }).click();
    const popup = page.getByRole('dialog', { name: new RegExp(`Anteprima comunicazione per.*${cognome}`) });
    await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma invio' }));
    await page.reload();

    const rigaInviata = page.locator('tr', { hasText: cognome });
    await expect(rigaInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // 110 retta + 2 marca da bollo (default), 0 pasti/extra.
    await expect(rigaInviata).toContainText('112,00');
  });

  // Non riproducibile da e2e: la produzione (VERCEL_ENV=production) non si
  // simula contro il server di test. La scelta è pura e coperta da
  // lib/email.test.ts (modalitaInvioEmail).
  test("l'invio simulato è ignorato in produzione (coperto da unit)", async () => {
    test.skip(true, 'coperto da lib/email.test.ts (modalitaInvioEmail)');
  });

  test("modificare una voce di costo prima dell'invio usa il valore modificato", async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-modifica-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    // Correzione ad-hoc che esula dal calcolo automatico: nessun gettone
    // è dovuto per questo bambino (calcolato a 0), eppure scrivo un
    // importo — dimostra che il valore scritto viene usato così com'è
    // (le voci modificabili sono solo gettoni, costi extra e nota, RET-16).
    await riga.getByLabel(new RegExp(`Gettoni pre-asilo per.*${cognome}`)).fill('20');

    page.once('dialog', (dialog) => dialog.accept());
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Invia comunicazioni' }));
    await page.reload();

    const rigaInviata = page.locator('tr', { hasText: cognome });
    await expect(rigaInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // 200 retta (fissa) + 2 marca da bollo (fissa) + 20 gettoni pre ad-hoc, 0 pasti/extra.
    await expect(rigaInviata).toContainText('222,00');
  });

  test('retta, marca da bollo, costo pasti, conguaglio, pre/post-asilo e credito/debito non sono modificabili dalla tabella', async ({
    page,
  }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-non-modificabile-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga.getByLabel(new RegExp(`Retta per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Marca da bollo per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Costo pasti per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Credito/Debito per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Nota credito/debito per.*${cognome}`))).toHaveCount(0);
    // Dal #414 anche conguaglio pasti, pre-asilo e post-asilo sono testo (RET-14, RET-15).
    await expect(riga.getByLabel(new RegExp(`Conguaglio pasti mese precedente per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`^Pre-asilo per.*${cognome}`))).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`^Post-asilo per.*${cognome}`))).toHaveCount(0);
    // Restano comunque visibili come testo, non spariscono dalla riga.
    await expect(riga).toContainText('200,00');
    await expect(riga).toContainText('2,00');
    // Le voci ancora modificabili restano tali sulla stessa riga.
    await expect(riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`))).toBeVisible();
  });

  test('gli importi in euro mostrano il simbolo €', async ({ page }) => {
    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-simbolo-euro-${Date.now()}@example.com`,
      prezzoMensile: '200',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    const riga = page.locator('tr', { hasText: cognome });
    // Ogni importo mostra il simbolo, testo semplice o campo compilabile.
    await expect(riga).toContainText('200,00 €'); // Retta
    await expect(riga).toContainText('2,00 €'); // Marca da bollo
    await expect(riga).toContainText('0,00 €'); // Pasti mese corrente, Credito/Debito (prezzoBuonoPasto 0)
    await expect(riga).toContainText('202,00 €'); // Totale (200 retta + 2 marca da bollo)
    // Gettoni pre/Gettoni post/Costi extra (conguaglio e pre/post-asilo sono ora testo
    // con il simbolo nel valore): simbolo fuori dal campo compilabile, uno per ciascuno dei tre campi.
    await expect(riga.getByText('€', { exact: true })).toHaveCount(3);
  });

  test('annullare l\'invio di una comunicazione la rende di nuovo inviabile', async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-annulla-${Date.now()}@example.com`,
      prezzoMensile: '150',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    page.once('dialog', (dialog) => dialog.accept());
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Invia comunicazioni' }));
    await page.reload();

    const rigaInviata = page.locator('tr', { hasText: cognome });
    await expect(rigaInviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });

    await clickEAttendiAzione(page, rigaInviata.getByRole('button', { name: 'Annulla invio' }));
    await page.reload();

    // Tornato "da inviare": niente più "Inviata il", ricompaiono i campi.
    const rigaTornata = page.locator('tr', { hasText: cognome });
    await expect(rigaTornata.getByText(/Inviata il/)).toHaveCount(0);
    await expect(rigaTornata.getByLabel(new RegExp(`Costi extra per.*${cognome}`))).toBeVisible();

    // E può essere effettivamente reinviato.
    page.once('dialog', (dialog) => dialog.accept());
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Invia comunicazioni' }));
    await page.reload();
    const rigaReinviata = page.locator('tr', { hasText: cognome });
    await expect(rigaReinviata.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
  });

  test("il popup di conferma è necessario per l'invio massivo: annullandolo nessuna email parte", async ({
    page,
  }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-annulla-popup-${Date.now()}@example.com`,
      prezzoMensile: '150',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    page.once('dialog', (dialog) => dialog.dismiss());
    // Il popup nativo si chiude dentro click(): nessuna azione parte, quindi
    // non c'è nessuna risposta da attendere.
    await page.getByRole('button', { name: 'Invia comunicazioni' }).click();

    // Nessun invio: il bambino resta "da inviare".
    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga.getByText(/Inviata il/)).toHaveCount(0);
    await expect(riga.getByLabel(new RegExp(`Costi extra per.*${cognome}`))).toBeVisible();
  });

  test('un bambino già comunicato questo mese non viene reinviato', async ({ page }) => {
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");

    const cognome = await creaBambinoConCosti(page, {
      email: `e2e-retta-doppio-${Date.now()}@example.com`,
      prezzoMensile: '150',
      prezzoBuonoPasto: '0',
    });

    await page.goto('/admin/rette');
    page.once('dialog', (dialog) => dialog.accept());
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Invia comunicazioni' }));
    await page.reload();

    const riga = page.locator('tr', { hasText: cognome });
    await expect(riga.getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
    // Nessun campo modificabile (né «Costi extra» né la nota) per un bambino già
    // comunicato. Si contano i campi che l'utente può usare: gli eventuali <input
    // type="hidden"> che React aggiunge ai pulsanti con una Server Action
    // (qui «Annulla invio») non sono campi.
    await expect(riga.locator('input:not([type="hidden"])')).toHaveCount(0);
  });

  test('configurare il template della mail', async ({ page }) => {
    await page.goto('/admin/rette');
    await page.getByRole('link', { name: 'Modello email' }).click();
    await page.waitForURL('/admin/rette/template');
    await expect(page.getByRole('heading', { name: 'Modello email retta' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);

    const oggettoUnico = `Promemoria retta E2E ${Date.now()} {{mese}}`;
    await page.getByLabel('Oggetto').fill(oggettoUnico);
    // "Ultimo salvataggio" può essere già presente da un salvataggio
    // precedente del modello (riga unica, condivisa): aspetto la risposta
    // della Server Action prima di ricaricare (issue #70).
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva modello' }));
    await expect(page.getByLabel('Oggetto')).toHaveValue(oggettoUnico, { timeout: 20_000 });

    // Unico feedback visibile del salvataggio riuscito (specs/56): il
    // form non cambia aspetto altrimenti (stesso testo appena scritto),
    // quindi senza questa data non ci sarebbe modo di accorgersi che è
    // davvero avvenuto.
    await expect(page.getByText('Ultimo salvataggio:', { exact: false })).toContainText(
      /\d{2}\/\d{2}\/\d{4} alle \d{2}:\d{2}/
    );

    await page.reload();
    await expect(page.getByLabel('Oggetto')).toHaveValue(oggettoUnico);
  });

  // --- Gettoni pre e post-asilo del mese precedente (RET-01..RET-12, issue #400) ---
  // Ogni test crea il SUO bambino fixture (costi, presenze del mese precedente) e lo
  // elimina alla fine; l'invio passa dall'anteprima singola con "Conferma senza
  // inviare" (registra la comunicazione, nessuna email, quindi nessuno skip per la posta).
  let db: SupabaseClient;

  test.beforeAll(async () => {
    const connesso = await accediComeAdminDb();
    if (connesso) db = connesso;
  });

  // Presenze del mese precedente: `pre` giorni con pre-asilo, `post` con post-asilo.
  const presenze = (pre: number, post: number) => async (b: BambinoFixture) => {
    await inserisciPresenzeMesePrecedente(db, b, { pre, post });
  };

  async function conBambino(
    fn: (bambino: BambinoFixture) => Promise<void>,
    prepara?: (bambino: BambinoFixture) => Promise<void>
  ) {
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    const bambino = await creaBambinoFixture(db);
    try {
      await impostaCostiGettoni(db, bambino);
      if (prepara) await prepara(bambino);
      await fn(bambino);
    } finally {
      await eliminaBambinoFixture(db, bambino.id);
    }
  }

  async function confermaSenzaInviare(page: import('@playwright/test').Page, bambino: BambinoFixture) {
    const popup = await apriAnteprima(page, bambino);
    await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
    await page.reload();
    await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
  }

  test('RET-01: i gettoni pre e post-asilo del mese precedente compaiono nella retta', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      // 3 giorni pre x 7,00 = 21; 2 giorni post x 8,00 = 16.
      await expect(campoGettoni(riga, bambino, 'pre')).toHaveValue('21');
      await expect(campoGettoni(riga, bambino, 'post')).toHaveValue('16');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('3 gettoni');
      await expect(numeroGettoni(riga, 'post')).toHaveText('2 gettoni');
      await nessunaViolazioneA11yGrave(page);
    }, presenze(3, 2));
  });

  test('RET-01: una voce senza giorni non coperti mostra 0,00 e 0 gettoni', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      await expect(campoGettoni(riga, bambino, 'pre')).toHaveValue('0');
      await expect(campoGettoni(riga, bambino, 'post')).toHaveValue('0');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('0 gettoni');
      await expect(numeroGettoni(riga, 'post')).toHaveText('0 gettoni');
    });
  });

  test("RET-02: un giorno è coperto se l'abbonamento della voce c'era nella retta di quel mese", async ({ page }) => {
    // A: retta di M-1 inviata con pre addebitato (70) e post a zero, mentre i flag attuali
    // sono opposti (pre spento, post acceso): conta la retta, non il flag.
    // B: nessuna retta di M-1, vale il flag attuale (pre acceso, post spento).
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    const a = await creaBambinoFixture(db);
    const b = await creaBambinoFixture(db);
    try {
      await impostaCostiGettoni(db, a, { abbonamentoPre: false, abbonamentoPost: true });
      await presenze(3, 2)(a);
      await inserisciRettaInviata(db, a, mesePrecedenteRoma(), { costoPreAsilo: 70, costoPostAsilo: 0 });
      await impostaCostiGettoni(db, b, { abbonamentoPre: true, abbonamentoPost: false });
      await presenze(3, 2)(b);

      await page.goto('/admin/rette');
      const rigaA = rigaRette(page, a);
      await expect(campoGettoni(rigaA, a, 'pre')).toHaveValue('0');
      // Post non coperto in M-1 (quota 0) ma abbonamento post acceso nel mese: numero 2, importo 0 (RET-13).
      await expect(campoGettoni(rigaA, a, 'post')).toHaveValue('0');
      await expect(numeroGettoni(rigaA, 'post')).toHaveText('2 gettoni');
      const rigaB = rigaRette(page, b);
      await expect(campoGettoni(rigaB, b, 'pre')).toHaveValue('0');
      await expect(campoGettoni(rigaB, b, 'post')).toHaveValue('16');
      await expect(numeroGettoni(rigaB, 'post')).toHaveText('2 gettoni');
    } finally {
      await eliminaBambinoFixture(db, a.id);
      await eliminaBambinoFixture(db, b.id);
    }
  });

  test('RET-03: i giorni di chiusura non generano gettoni', async ({ page }) => {
    // Le presenze si scrivono solo in giorni aperti (trigger): la chiusura si registra
    // DOPO le presenze. I fine settimana sono coperti dai test unit.
    let eliminaChiusura: (() => Promise<void>) | undefined;
    try {
      await conBambino(async (bambino) => {
        const giorni = primiGiorniFeriali(mesePrecedenteRoma(), 3);
        eliminaChiusura = await inserisciChiusura(db, giorni[1]);
        await page.goto('/admin/rette');
        const riga = rigaRette(page, bambino);
        // 3 presenze con pre-asilo, una in giorno di chiusura: 2 x 7,00.
        await expect(campoGettoni(riga, bambino, 'pre')).toHaveValue('14');
        await expect(numeroGettoni(riga, 'pre')).toHaveText('2 gettoni');
      }, presenze(3, 0));
    } finally {
      await eliminaChiusura?.();
    }
  });

  test("RET-04: il cambio d'anno e i mesi senza presenze (coperto da unit)", async () => {
    // Gennaio -> dicembre e settembre -> agosto dipendono dal mese in cui gira la suite.
    test.skip(true, 'coperto da lib/prezzi.test.ts (gettoniMesePrecedente)');
  });

  test('RET-05: il totale della retta include i gettoni, anche modificati a mano', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      // 100 retta + 2 marca da bollo + 21 + 16 gettoni = 139,00.
      await expect(riga).toContainText('139,00');

      // Correzione a mano: il totale comunicato usa il valore scritto.
      await campoGettoni(riga, bambino, 'pre').fill('10');
      await confermaSenzaInviare(page, bambino);
      const rigaInviata = rigaRette(page, bambino);
      // 100 + 2 + 10 + 16 = 128,00.
      await expect(rigaInviata).toContainText('128,00');
      await expect(importoGettoniInviato(rigaInviata, 'pre')).toHaveText('10,00 €');
      // Il numero non cambia con l'importo scritto.
      await expect(numeroGettoni(rigaInviata, 'pre')).toHaveText('3 gettoni');
    }, presenze(3, 2));
  });

  test('RET-06: i gettoni inviati restano quelli comunicati', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      await confermaSenzaInviare(page, bambino);
      await expect(importoGettoniInviato(rigaRette(page, bambino), 'pre')).toHaveText('21,00 €');
      await expect(rigaRette(page, bambino)).toContainText('139,00');

      // Dopo l'invio cambiano presenze, abbonamento e prezzo del gettone.
      const giorni = primiGiorniFeriali(mesePrecedenteRoma(), 5);
      const { error } = await db
        .from('presenze')
        .insert({ bambino_id: bambino.id, data: giorni[4], stato: 'presente', pre_asilo: true, post_asilo: false });
      expect(error?.message ?? null).toBeNull();
      await impostaCostiGettoni(db, bambino, { abbonamentoPre: true, gettonePre: 9 });

      await page.reload();
      const riga = rigaRette(page, bambino);
      await expect(importoGettoniInviato(riga, 'pre')).toHaveText('21,00 €');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('3 gettoni');
      await expect(importoGettoniInviato(riga, 'post')).toHaveText('16,00 €');
      await expect(riga).toContainText('139,00');
    }, presenze(3, 2));
  });

  test('RET-06: una retta inviata prima del rilascio mostra 0,00 € e 0 gettoni, con il totale di sempre', async ({ page }) => {
    await conBambino(async (bambino) => {
      // Retta inviata senza valorizzare le colonne nuove (default 0), come le vecchie.
      await inserisciRettaInviata(db, bambino, meseCorrenteRoma());
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      await expect(importoGettoniInviato(riga, 'pre')).toHaveText('0,00 €');
      await expect(importoGettoniInviato(riga, 'post')).toHaveText('0,00 €');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('0 gettoni');
      await expect(numeroGettoni(riga, 'post')).toHaveText('0 gettoni');
      await expect(riga).toContainText('160,00');
    }, presenze(3, 2));
  });

  test('RET-07: una retta non ancora inviata mostra i gettoni subito', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      await expect(campoGettoni(rigaRette(page, bambino), bambino, 'pre')).toHaveValue('0');

      // Registro due pre-asilo nel mese precedente e ricarico.
      const giorni = primiGiorniFeriali(mesePrecedenteRoma(), 2);
      for (const data of giorni) {
        const { error } = await db
          .from('presenze')
          .insert({ bambino_id: bambino.id, data, stato: 'presente', pre_asilo: true, post_asilo: false });
        expect(error?.message ?? null).toBeNull();
      }
      await page.reload();
      await expect(campoGettoni(rigaRette(page, bambino), bambino, 'pre')).toHaveValue('14');
      await expect(numeroGettoni(rigaRette(page, bambino), 'pre')).toHaveText('2 gettoni');

      // Li tolgo e ricarico: torna a zero.
      const { error } = await db.from('presenze').update({ pre_asilo: false }).eq('bambino_id', bambino.id);
      expect(error?.message ?? null).toBeNull();
      await page.reload();
      await expect(campoGettoni(rigaRette(page, bambino), bambino, 'pre')).toHaveValue('0');
    });
  });

  test('RET-08: una retta annullata e rifatta usa le regole e i dati di oggi', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      await confermaSenzaInviare(page, bambino);
      await expect(importoGettoniInviato(rigaRette(page, bambino), 'pre')).toHaveText('21,00 €');

      // Cambiano abbonamento pre (ora coperto) e prezzo del gettone post (9,00).
      await impostaCostiGettoni(db, bambino, { abbonamentoPre: true, gettonePost: 9 });
      await clickEAttendiAzione(page, rigaRette(page, bambino).getByRole('button', { name: 'Annulla invio' }));
      await page.reload();

      const riga = rigaRette(page, bambino);
      await expect(riga.getByText(/Inviata il/)).toHaveCount(0);
      await expect(campoGettoni(riga, bambino, 'pre')).toHaveValue('0');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('0 gettoni');
      await expect(campoGettoni(riga, bambino, 'post')).toHaveValue('18');
      await expect(numeroGettoni(riga, 'post')).toHaveText('2 gettoni');
    }, presenze(3, 2));
  });

  test('RET-13: con l\'abbonamento della voce nel mese i gettoni valgono 0,00 € ma il numero resta', async ({ page }) => {
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    const conAbbonamento = await creaBambinoFixture(db);
    const senza = await creaBambinoFixture(db);
    try {
      // Con abbonamento pre nel mese M; la retta di M-1 non lo copriva (quota pre 0): 3 gettoni pre
      // non coperti, importo azzerato. Il post non ha abbonamento: 2 x 8,00 = 16.
      await impostaCostiGettoni(db, conAbbonamento, { abbonamentoPre: true });
      await presenze(3, 2)(conAbbonamento);
      await inserisciRettaInviata(db, conAbbonamento, mesePrecedenteRoma(), { costoPreAsilo: 0, costoPostAsilo: 0 });
      // Senza abbonamento: come RET-01.
      await impostaCostiGettoni(db, senza);
      await presenze(3, 2)(senza);

      await page.goto('/admin/rette');
      const riga = rigaRette(page, conAbbonamento);
      await expect(campoGettoni(riga, conAbbonamento, 'pre')).toHaveValue('0');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('3 gettoni');
      await expect(campoGettoni(riga, conAbbonamento, 'post')).toHaveValue('16');
      await expect(numeroGettoni(riga, 'post')).toHaveText('2 gettoni');
      // 100 retta + 2 marca da bollo + 70 pre-asilo + 0 gettoni pre + 16 gettoni post = 188,00.
      await expect(riga).toContainText('188,00');

      const rigaSenza = rigaRette(page, senza);
      await expect(campoGettoni(rigaSenza, senza, 'pre')).toHaveValue('21');
      await expect(numeroGettoni(rigaSenza, 'pre')).toHaveText('3 gettoni');
      await nessunaViolazioneA11yGrave(page);

      // Retta inviata: registra 0,00 € con il numero, e non cambia più.
      await confermaSenzaInviare(page, conAbbonamento);
      const inviata = rigaRette(page, conAbbonamento);
      await expect(importoGettoniInviato(inviata, 'pre')).toHaveText('0,00 €');
      await expect(numeroGettoni(inviata, 'pre')).toHaveText('3 gettoni');
      await expect(importoGettoniInviato(inviata, 'post')).toHaveText('16,00 €');
      await expect(inviata).toContainText('188,00');

      // Pagamenti del bambino: 0,00 € con il numero dei gettoni.
      await page.goto(`/admin/pagamenti-bambino?bambino=${conAbbonamento.id}`);
      await expect(page.getByRole('cell', { name: /^0,00 €.*3 gettoni$/ })).toBeVisible();
      await expect(page.getByRole('cell', { name: /^16,00 €.*2 gettoni$/ })).toBeVisible();
      await nessunaViolazioneA11yGrave(page);
    } finally {
      await eliminaBambinoFixture(db, conAbbonamento.id);
      await eliminaBambinoFixture(db, senza.id);
    }
  });

  // --- Tabella rette: voci di sola lettura, totale live, avvisi (RET-14..RET-21, issue #414) ---

  test('RET-14: il conguaglio pasti è testo e sotto compaiono i pasti non usufruiti', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const testoIntestazione = await page
        .getByText(/Pasti potenziali del mese precedente \(giorni di apertura\): \d+/)
        .textContent();
      const potenziali = Number(testoIntestazione?.match(/apertura\): (\d+)/)?.[1]);
      expect(potenziali).toBeGreaterThan(2);

      const riga = rigaRette(page, bambino);
      // Nessun pasto "sì" nel mese precedente: tutti i potenziali sono non usufruiti.
      await expect(conguaglioPasti(riga)).toBeVisible();
      await expect(riga.getByLabel(/Conguaglio pasti mese precedente per/)).toHaveCount(0);
      await expect(pastiNonUsufruiti(riga)).toHaveText(`${potenziali} pasti non usufruiti`);
      await nessunaViolazioneA11yGrave(page);
    });

    // Con 2 pasti "sì": potenziali - 2.
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const testoIntestazione = await page
        .getByText(/Pasti potenziali del mese precedente \(giorni di apertura\): \d+/)
        .textContent();
      const potenziali = Number(testoIntestazione?.match(/apertura\): (\d+)/)?.[1]);
      await expect(pastiNonUsufruiti(rigaRette(page, bambino))).toHaveText(`${potenziali - 2} pasti non usufruiti`);
    }, (bambino) => inserisciPastiMesePrecedente(db, bambino, 2));
  });

  test('RET-14: le rette inviate e i mesi passati non mostrano i pasti non usufruiti', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      await confermaSenzaInviare(page, bambino);
      await expect(pastiNonUsufruiti(rigaRette(page, bambino))).toHaveCount(0);

      await inserisciRettaConGettoni(db, bambino, mesePrecedenteRoma(), { rettaMensile: 100, totale: 100 });
      await page.goto(`/admin/rette?mese=${mesePrecedenteRoma()}`);
      await expect(rigaRette(page, bambino)).toBeVisible();
      await expect(pastiNonUsufruiti(rigaRette(page, bambino))).toHaveCount(0);
    });
  });

  test('RET-15: pre-asilo e post-asilo sono testo con il prezzo dei costi del bambino', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      // Pre richiesto (70,00), post no (0,00).
      await expect(costoAsilo(riga, 'pre')).toHaveText('70,00 €');
      await expect(costoAsilo(riga, 'post')).toHaveText('0,00 €');
      await expect(riga.getByLabel(/^Pre-asilo per/)).toHaveCount(0);
      await expect(riga.getByLabel(/^Post-asilo per/)).toHaveCount(0);
      await nessunaViolazioneA11yGrave(page);
    }, (bambino) => impostaCostiGettoni(db, bambino, { abbonamentoPre: true }));
  });

  test('RET-16: le sole voci modificabili sono gettoni, costi extra e nota; vuoto o negativo valgono 0', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      await expect(riga.locator('input:not([type="hidden"])')).toHaveCount(4);
      await expect(campoGettoni(riga, bambino, 'pre')).toBeVisible();
      await expect(campoGettoni(riga, bambino, 'post')).toBeVisible();
      await expect(campoCostiExtra(riga, bambino)).toBeVisible();
      await expect(campoNotaExtra(riga, bambino)).toBeVisible();

      // 100 retta + 2 marca da bollo = 102,00. Vuoto o negativo valgono 0: nessun errore sul campo.
      await expect(totaleRiga(riga)).toHaveText('102,00 €');
      await campoCostiExtra(riga, bambino).fill('');
      await expect(totaleRiga(riga)).toHaveText('102,00 €');
      await campoCostiExtra(riga, bambino).fill('-5');
      await expect(totaleRiga(riga)).toHaveText('102,00 €');
      await expect(campoCostiExtra(riga, bambino)).not.toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
    });
  });

  test('RET-17: il totale della riga si aggiorna mentre modifico i campi', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      const totale = totaleRiga(riga);
      // 100 retta + 2 marca da bollo + 21 + 16 gettoni = 139,00.
      await expect(totale).toHaveText('139,00 €');

      await campoCostiExtra(riga, bambino).fill('15');
      await expect(totale).toHaveText('154,00 €');
      await campoGettoni(riga, bambino, 'pre').fill('10');
      await expect(totale).toHaveText('143,00 €');
      // Svuotando i campi vale 0.
      await campoCostiExtra(riga, bambino).fill('');
      await campoGettoni(riga, bambino, 'post').fill('');
      await expect(totale).toHaveText('112,00 €');

      // Nessun annuncio agli screen reader a ogni tasto: nessuna regione live nella riga.
      await expect(riga.locator('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]')).toHaveCount(0);

      // All'invio il totale comunicato è quello del server, uguale a quello mostrato.
      await confermaSenzaInviare(page, bambino);
      await expect(totaleRiga(rigaRette(page, bambino))).toHaveText('112,00 €');
      await nessunaViolazioneA11yGrave(page);
    }, presenze(3, 2));
  });

  test('RET-18: all\'invio il server ricalcola conguaglio, pre-asilo e post-asilo (modulo manomesso)', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      // Simulo un modulo manomesso: aggiungo i vecchi campi con valori assurdi.
      await campoCostiExtra(riga, bambino).evaluate((el, id) => {
        const input = el as HTMLInputElement;
        const form = input.form ?? document.querySelector('form');
        for (const [nome, valore] of [
          ['conguaglio_pasti', '-999'],
          ['pre_asilo', '1'],
          ['post_asilo', '500'],
        ]) {
          const nascosto = document.createElement('input');
          nascosto.type = 'hidden';
          nascosto.name = `${nome}_${id}`;
          nascosto.value = valore;
          form?.appendChild(nascosto);
        }
      }, bambino.id);
      // Gettoni, costi extra e nota restano quelli scritti nel modulo.
      await campoCostiExtra(riga, bambino).fill('5');

      await confermaSenzaInviare(page, bambino);
      const inviata = rigaRette(page, bambino);
      // 100 retta + 2 marca da bollo + 70 pre-asilo (scheda) + 0 post + 0 conguaglio + 5 extra = 177,00.
      await expect(totaleRiga(inviata)).toHaveText('177,00 €');
      await expect(inviata).not.toContainText('500,00');
      await expect(inviata).not.toContainText('999');
    }, (bambino) => impostaCostiGettoni(db, bambino, { abbonamentoPre: true }));
  });

  test('RET-19: avviso se l\'importo dei gettoni supera l\'abbonamento della voce', async ({ page }) => {
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      const pre = campoGettoni(riga, bambino, 'pre');
      const post = campoGettoni(riga, bambino, 'post');

      // Abbonamento della scheda 70,00, non attivo nel mese: 70,01 avvisa.
      await pre.fill('70.01');
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveText(TESTO_AVVISO_GETTONI.pre);
      await expect(pre).toHaveAccessibleDescription(TESTO_AVVISO_GETTONI.pre);
      await expect(pre).not.toHaveAttribute('aria-invalid', 'true');
      // Pre e post sono indipendenti.
      await expect(avvisoGettoniRette(riga, 'post')).toHaveCount(0);
      await nessunaViolazioneA11yGrave(page);

      // Strettamente maggiore: 70,00 non avvisa; si aggiorna mentre scrivo.
      await pre.fill('70');
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveCount(0);
      await pre.fill('70.01');
      await expect(avvisoGettoniRette(riga, 'pre')).toBeVisible();
      await post.fill('70.01');
      await expect(avvisoGettoniRette(riga, 'post')).toHaveText(TESTO_AVVISO_GETTONI.post);
      await expect(post).toHaveAccessibleDescription(TESTO_AVVISO_GETTONI.post);

      // L'avviso non blocca né cambia l'invio.
      await confermaSenzaInviare(page, bambino);
      await expect(importoGettoniInviato(rigaRette(page, bambino), 'pre')).toHaveText('70,01 €');
    });
  });

  test('RET-20: quando l\'avviso sui gettoni non compare', async ({ page }) => {
    // Importo 0 e abbonamento attivo nel mese.
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      await expect(campoGettoni(riga, bambino, 'pre')).toHaveValue('0');
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveCount(0);
      // Abbonamento pre attivo: nessun avviso anche con un importo scritto a mano molto alto.
      await campoGettoni(riga, bambino, 'pre').fill('99');
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveCount(0);
      // Il post, senza abbonamento, avvisa: l'esenzione vale solo per la propria voce.
      await campoGettoni(riga, bambino, 'post').fill('99');
      await expect(avvisoGettoniRette(riga, 'post')).toBeVisible();
    }, (bambino) => impostaCostiGettoni(db, bambino, { abbonamentoPre: true }));

    // Retta già inviata e mese passato: nessun avviso, anche con gettoni sopra l'abbonamento.
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      await campoGettoni(rigaRette(page, bambino), bambino, 'pre').fill('99');
      await expect(avvisoGettoniRette(rigaRette(page, bambino), 'pre')).toBeVisible();
      await confermaSenzaInviare(page, bambino);
      await expect(avvisoGettoniRette(rigaRette(page, bambino), 'pre')).toHaveCount(0);
      await expect(importoGettoniInviato(rigaRette(page, bambino), 'pre')).toHaveText('99,00 €');

      await inserisciRettaConGettoni(db, bambino, mesePrecedenteRoma(), {
        rettaMensile: 100,
        gettoniPre: { importo: 99, numero: 5 },
        totale: 199,
      });
      await page.goto(`/admin/rette?mese=${mesePrecedenteRoma()}`);
      await expect(importoGettoniInviato(rigaRette(page, bambino), 'pre')).toHaveText('99,00 €');
      await expect(avvisoGettoniRette(rigaRette(page, bambino), 'pre')).toHaveCount(0);
      await nessunaViolazioneA11yGrave(page);
    });
  });

  test('RET-21: il prezzo di confronto è quello della scheda, o di «Prezzi» se la scheda è 0', async ({ page }) => {
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    // Il prezzo di «Prezzi» è condiviso con altri file: lo leggo, non lo cambio.
    const abbonamentoPrezzi = (await leggiPrezzi(db)).abbonamento_pre_asilo;
    test.skip(abbonamentoPrezzi <= 0 || abbonamentoPrezzi >= 9999, 'serve un abbonamento pre-asilo in «Prezzi» tra 0 e 9999');
    const soglia = abbonamentoPrezzi.toFixed(2);
    const sopra = (abbonamentoPrezzi + 0.01).toFixed(2);

    // Scheda a 0: conta «Prezzi».
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      const pre = campoGettoni(riga, bambino, 'pre');
      await pre.fill(sopra);
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveText(TESTO_AVVISO_GETTONI.pre);
      await pre.fill(soglia);
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveCount(0);
    }, (bambino) => impostaCostiGettoni(db, bambino, { prezzoAbbonamentoPre: 0 }));

    // Scheda maggiore di 0 (30,00): conta la scheda, non «Prezzi».
    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      const riga = rigaRette(page, bambino);
      const pre = campoGettoni(riga, bambino, 'pre');
      await pre.fill('30.01');
      await expect(avvisoGettoniRette(riga, 'pre')).toBeVisible();
      await pre.fill('30');
      await expect(avvisoGettoniRette(riga, 'pre')).toHaveCount(0);
    }, (bambino) => impostaCostiGettoni(db, bambino, { prezzoAbbonamentoPre: 30 }));
  });

  test('RET-09: il modello email contiene le righe dei gettoni dopo la migration (coperto da pgTAP)', async () => {
    // Il modello è una riga unica che altri test sovrascrivono: la verifica è sul DB
    // appena resettato (supabase/tests/database/modello_email_retta_gettoni.test.sql).
    test.skip(true, 'coperto da supabase/tests/database/modello_email_retta_gettoni.test.sql');
  });

  test('RET-10: la migration del modello email non duplica le righe (coperto da pgTAP)', async () => {
    test.skip(true, 'coperto da supabase/tests/database/modello_email_retta_gettoni.test.sql');
  });

  test('RET-11: i gettoni sono usabili come segnaposto nella mail', async ({ page }) => {
    await page.goto('/admin/rette/template');
    for (const segnaposto of [
      '{{gettoni_pre_asilo}}',
      '{{numero_gettoni_pre_asilo}}',
      '{{gettoni_post_asilo}}',
      '{{numero_gettoni_post_asilo}}',
    ]) {
      await expect(page.getByText(segnaposto, { exact: true })).toBeVisible();
    }
    await nessunaViolazioneA11yGrave(page);

    const corpo = `Gettoni: pre [{{gettoni_pre_asilo}}] n.[{{numero_gettoni_pre_asilo}}] post [{{gettoni_post_asilo}}] n.[{{numero_gettoni_post_asilo}}] E2E ${Date.now()}`;
    await page.getByLabel('Corpo').fill(corpo);
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva modello' }));
    await expect(page.getByLabel('Corpo')).toHaveValue(corpo, { timeout: 20_000 });

    await conBambino(async (bambino) => {
      await page.goto('/admin/rette');
      // Valori del form al momento dell'invio: il post è corretto a mano (16 -> 12,5).
      await campoGettoni(rigaRette(page, bambino), bambino, 'post').fill('12.5');
      const popup = await apriAnteprima(page, bambino);
      await expect(popup).toContainText('pre [21,00] n.[3] post [12,50] n.[2]');
      await popup.getByRole('button', { name: 'Annulla' }).click();
    }, presenze(3, 2));
  });

  test('RET-12: i gettoni sono visibili nelle comunicazioni inviate e nei mesi passati', async ({ page }) => {
    await conBambino(async (bambino) => {
      // Mese corrente: retta appena inviata.
      await page.goto('/admin/rette');
      await confermaSenzaInviare(page, bambino);
      const riga = rigaRette(page, bambino);
      await expect(importoGettoniInviato(riga, 'pre')).toHaveText('21,00 €');
      await expect(numeroGettoni(riga, 'pre')).toHaveText('3 gettoni');
      await expect(importoGettoniInviato(riga, 'post')).toHaveText('16,00 €');
      await expect(numeroGettoni(riga, 'post')).toHaveText('2 gettoni');

      // Mese passato: retta registrata con i gettoni.
      await inserisciRettaConGettoni(db, bambino, mesePrecedenteRoma(), {
        rettaMensile: 100,
        gettoniPre: { importo: 35, numero: 5 },
        gettoniPost: { importo: 16, numero: 2 },
        totale: 151,
      });
      await page.goto(`/admin/rette?mese=${mesePrecedenteRoma()}`);
      const rigaPassata = rigaRette(page, bambino);
      await expect(importoGettoniInviato(rigaPassata, 'pre')).toHaveText('35,00 €');
      await expect(numeroGettoni(rigaPassata, 'pre')).toHaveText('5 gettoni');
      await expect(importoGettoniInviato(rigaPassata, 'post')).toHaveText('16,00 €');
      await expect(numeroGettoni(rigaPassata, 'post')).toHaveText('2 gettoni');
      await nessunaViolazioneA11yGrave(page);
    }, presenze(3, 2));
  });

  // --- Quota di iscrizione: promemoria nella mail e indicatore (ISC-23..ISC-36, issue #442) ---
  // Prezzo della quota e modello email sono una riga unica: ogni test li imposta con
  // `conImpostazioniIscrizione` e li rimette com'erano. Servono mesi da settembre a
  // giugno (luglio e agosto non hanno retta: ISC-25, ISC-35, coperti da unit).
  const PREZZO_QUOTA = 112;

  function serveMeseConRetta() {
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    test.skip(meseSenzaRetta(), 'luglio e agosto non hanno retta né promemoria');
  }

  test('ISC-23: il modello email ha il testo del promemoria iscrizione e i nuovi segnaposto', async ({ page }) => {
    test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
    // Il testo si legge dal modello salvato: lo si rimette com'era alla fine.
    await conImpostazioniIscrizione(db, {}, async () => {
      await page.goto('/admin/rette/template');
      const campo = campoTestoPromemoria(page);
      await expect(campo).toBeVisible();
      // Oltre a oggetto e corpo.
      await expect(page.getByLabel('Oggetto')).toBeVisible();
      await expect(page.getByLabel('Corpo')).toBeVisible();
      await expect(campo).toHaveValue(new RegExp(FRASE_BONIFICO_SINGOLO));
      for (const segnaposto of ['{{promemoria_iscrizione}}', '{{importo_iscrizione}}', '{{anno_scolastico}}']) {
        await expect(page.getByText(segnaposto, { exact: true })).toBeVisible();
      }
      await nessunaViolazioneA11yGrave(page);

      // Modifico il testo e salvo: i prossimi invii usano il testo nuovo.
      const nuovo = `Promemoria E2E ${Date.now()} per {{anno_scolastico}}: € {{importo_iscrizione}}`;
      await campo.fill(nuovo);
      await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva modello' }));
      await expect(page.getByText('Ultimo salvataggio:', { exact: false })).toContainText(
        /\d{2}\/\d{2}\/\d{4} alle \d{2}:\d{2}/
      );
      await page.reload();
      await expect(campoTestoPromemoria(page)).toHaveValue(nuovo);
      const { data } = await db.from('impostazioni_email_retta').select('testo_promemoria_iscrizione').eq('id', true).single();
      expect(data?.testo_promemoria_iscrizione).toBe(nuovo);
    });
  });

  test('ISC-24: la mail contiene il promemoria se la quota non è pagata (nessuna registrazione)', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await expect(popup).toContainText(`Iscrizione ${etichettaAnnoCorrente()} di € 112,00 ${MARCATORE_PROMEMORIA}`);
        await expect(popup).not.toContainText('{{');
        // Il totale non include la quota: 100 retta + 2 marca da bollo (ISC-27).
        await expect(popup).toContainText('Totale: 102,00');
        await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
        await page.reload();
        await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });

        const log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(true);
        expect(Number(log.importo_iscrizione_promemoria)).toBe(112);
        expect(Number(log.totale)).toBe(102);
      });
    });
  });

  test('ISC-24: anche con la quota in_attesa (dopo un annullo) la mail ha il promemoria', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [{ stato: 'in_attesa' }], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await expect(popup).toContainText(`Iscrizione ${etichettaAnnoCorrente()} di € 112,00 ${MARCATORE_PROMEMORIA}`);
        await popup.getByRole('button', { name: 'Annulla' }).click();
      });
    });
  });

  test('ISC-24: il promemoria compare anche nell\'invio vero, senza limite di invii', async ({ page }) => {
    serveMeseConRetta();
    test.skip(!emailDisponibile(), "richiede RESEND_API_KEY o EMAIL_DRY_RUN per inviare l'email");
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma invio' }));
        await page.reload();
        await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
        // ISC-28: il log dice che cosa è stato comunicato.
        const log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(true);
        expect(Number(log.importo_iscrizione_promemoria)).toBe(112);

        // Annullato e rifatto: la quota è ancora da pagare, il promemoria torna (ISC-29).
        await clickEAttendiAzione(page, rigaRette(page, bambino).getByRole('button', { name: 'Annulla invio' }));
        await page.reload();
        const secondo = await apriAnteprima(page, bambino);
        await expect(secondo).toContainText(MARCATORE_PROMEMORIA);
        await secondo.getByRole('button', { name: 'Annulla' }).click();
      });
    });
  });

  test('ISC-25: con la quota pagata (corretta o importo diverso) nessuna parola del promemoria', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(
        db,
        [{ stato: 'corretto', importo_atteso: 112 }, { stato: 'importo_diverso', importo_atteso: 112, importo_ricevuto: 100 }],
        async (bambini) => {
          for (const bambino of bambini) {
            await page.goto('/admin/rette');
            const popup = await apriAnteprima(page, bambino);
            await expect(popup).not.toContainText(MARCATORE_PROMEMORIA);
            await expect(popup).not.toContainText('{{promemoria_iscrizione}}');
            await expect(popup).toContainText('Prima.');
            await expect(popup).toContainText('Totale: 102,00');
            await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
            await page.reload();
            await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
            // ISC-28: "non incluso" e nessun importo.
            const log = await leggiLogPromemoria(db, bambino);
            expect(log.promemoria_iscrizione_incluso).toBe(false);
            expect(log.importo_iscrizione_promemoria).toBeNull();
          }
        }
      );
    });
  });

  test('ISC-25: con la quota a 0 in «Prezzi» la mail non ha il promemoria', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: 0 }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await expect(popup).not.toContainText(MARCATORE_PROMEMORIA);
        await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
        await page.reload();
        await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
        const log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(false);
        expect(log.importo_iscrizione_promemoria).toBeNull();
      });
    });
  });

  test('ISC-25: quota mancante, luglio e agosto (coperti da unit)', async () => {
    // `quota_iscrizione` è `not null` (migration 0076) e l'admin non può cancellare la riga dei
    // prezzi: la quota mancante non si riproduce dal DB di test; luglio e agosto dipendono dal
    // mese in cui gira la suite.
    test.skip(true, 'coperto da lib/comunicazioneRetta.test.ts (quotaIscrizioneDaPagare, calcolaPromemoriaIscrizione)');
  });

  test('ISC-26: il promemoria vuoto non lascia righe vuote di troppo (coperto da unit)', async () => {
    test.skip(true, 'coperto da lib/comunicazioneRetta.test.ts (corpoTestoRetta, corpoEmailHtmlRetta)');
  });

  test('ISC-27: la quota non entra nel totale della riga, dell\'anteprima e del log', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null, { stato: 'corretto', importo_atteso: 112 }], async ([daPagare, pagata]) => {
        await page.goto('/admin/rette');
        // Stessa retta, stesso totale (100 + 2 marca da bollo) con la quota da pagare o pagata.
        await expect(totaleRiga(rigaRette(page, daPagare))).toHaveText('102,00 €');
        await expect(totaleRiga(rigaRette(page, pagata))).toHaveText('102,00 €');
        const popup = await apriAnteprima(page, daPagare);
        await expect(popup).toContainText('Totale: 102,00');
        await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
        await page.reload();
        await expect(totaleRiga(rigaRette(page, daPagare))).toHaveText('102,00 €');
        expect(Number((await leggiLogPromemoria(db, daPagare)).totale)).toBe(102);
      });
    });
  });

  test('ISC-28: la comunicazione salva se conteneva il promemoria e con quale importo', async ({ page }) => {
    // Coperto dagli scenari ISC-24 ("Conferma senza inviare" e invio vero) e ISC-25 (non incluso,
    // nessun importo) che leggono il log; qui il prezzo cambia tra anteprima e invio: conta quello
    // del momento dell'invio, letto dal server.
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await expect(popup).toContainText('€ 112,00');
        // Nel frattempo (altra scheda) il prezzo diventa 130: prevale la situazione dell'invio (ISC-30).
        const { error } = await db.from('prezzi_predefiniti').update({ quota_iscrizione: 130 }).eq('id', true);
        expect(error?.message ?? null).toBeNull();
        await clickEAttendiAzione(page, popup.getByRole('button', { name: 'Conferma senza inviare' }));
        await page.reload();
        await expect(rigaRette(page, bambino).getByText(/Inviata il/)).toBeVisible({ timeout: 20_000 });
        const log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(true);
        expect(Number(log.importo_iscrizione_promemoria)).toBe(130);
      });
    });
  });

  test('ISC-29: le rette già inviate non cambiano, annullate e rifatte usano la situazione di oggi', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await confermaSenzaInviareDa(page, bambino);
        let log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(true);
        expect(Number(log.importo_iscrizione_promemoria)).toBe(112);

        // Dopo l'invio cambiano prezzo e registrazione della quota: il dato salvato non cambia mai.
        await db.from('prezzi_predefiniti').update({ quota_iscrizione: 130 }).eq('id', true);
        await inserisciQuota(db, bambino, annoInizioCorrente(), { stato: 'corretto', importo_atteso: 130 });
        log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(true);
        expect(Number(log.importo_iscrizione_promemoria)).toBe(112);

        // Annullata e rifatta: ricalcola con la situazione di oggi (quota ormai pagata).
        await page.reload();
        await clickEAttendiAzione(page, rigaRette(page, bambino).getByRole('button', { name: 'Annulla invio' }));
        await page.reload();
        await confermaSenzaInviareDa(page, bambino);
        log = await leggiLogPromemoria(db, bambino);
        expect(log.promemoria_iscrizione_incluso).toBe(false);
        expect(log.importo_iscrizione_promemoria).toBeNull();
      });
    });
  });

  test('ISC-29: una comunicazione inviata prima di questa funzione risulta "non incluso", senza importo', async () => {
    serveMeseConRetta();
    await conBambiniComunicabili(db, [null], async ([bambino]) => {
      // Inserita senza le colonne nuove, come le vecchie comunicazioni.
      await inserisciRettaInviata(db, bambino, meseCorrenteRoma());
      const log = await leggiLogPromemoria(db, bambino);
      expect(log.promemoria_iscrizione_incluso).toBe(false);
      expect(log.importo_iscrizione_promemoria).toBeNull();
    });
  });

  test("ISC-30: l'anteprima mostra il promemoria nel punto in cui sarà nella mail, solo per la quota da pagare", async ({
    page,
  }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo: TESTO_CON_MARCATORE, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null, { stato: 'corretto', importo_atteso: 112 }], async ([daPagare, pagata]) => {
        await page.goto('/admin/rette');
        const popupDaPagare = await apriAnteprima(page, daPagare);
        const testo = await testoAnteprima(popupDaPagare);
        const prima = testo.indexOf('Prima.');
        const promemoria = testo.indexOf(MARCATORE_PROMEMORIA);
        const totale = testo.indexOf('Totale: 102,00');
        expect(prima).toBeGreaterThanOrEqual(0);
        expect(promemoria).toBeGreaterThan(prima);
        expect(totale).toBeGreaterThan(promemoria);
        await popupDaPagare.getByRole('button', { name: 'Annulla' }).click();

        const popupPagata = await apriAnteprima(page, pagata);
        await expect(popupPagata).not.toContainText(MARCATORE_PROMEMORIA);
        await popupPagata.getByRole('button', { name: 'Annulla' }).click();
      });
    });
  });

  test('ISC-31: la migration inserisce il segnaposto nel modello e il testo del promemoria (coperto da pgTAP)', async () => {
    test.skip(true, 'coperto da supabase/tests/database/promemoria_iscrizione_retta.test.sql');
  });

  test('ISC-32: il markup nel promemoria è mostrato come testo e gli altri segnaposto restano scritti', async ({ page }) => {
    serveMeseConRetta();
    const testo = '<b>grassetto</b> <script>window.__isc32 = 1</script> & {{nome}} {{importo_iscrizione}} E2E-ISC32';
    await conImpostazioniIscrizione(db, { corpo: CORPO_CON_PROMEMORIA, testo, quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const popup = await apriAnteprima(page, bambino);
        await expect(popup).toContainText(
          '<b>grassetto</b> <script>window.__isc32 = 1</script> & {{nome}} 112,00 E2E-ISC32'
        );
        await expect(popup.locator('b')).toHaveCount(0);
        await expect(popup.locator('script')).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __isc32?: number }).__isc32)).toBeUndefined();
        await popup.getByRole('button', { name: 'Annulla' }).click();
      });
    });
  });

  // Indicatore in #443 (testid iscrizione-da-pagare, riepilogo-iscrizione-da-pagare).
  test.fixme('ISC-33: in "Rette" la riga segnala "Iscrizione da pagare" con il link "Registra"', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null, { stato: 'corretto', importo_atteso: 112 }, null], async ([daPagare, pagata, giaInviata]) => {
        const senzaCosti = await creaBambinoFixture(db);
        try {
          await inserisciRettaInviata(db, giaInviata, meseCorrenteRoma());
          await page.goto('/admin/rette');

          const indicatore = indicatoreIscrizione(rigaRette(page, daPagare));
          await expect(indicatore).toBeVisible();
          await expect(indicatore).toContainText('Iscrizione da pagare');
          const registra = indicatore.getByRole('link', { name: 'Registra' });
          await expect(registra).toHaveAttribute(
            'href',
            `/admin/pagamenti-bambino?bambino=${daPagare.id}&anno=${annoScolasticoDi(meseCorrenteRoma())}`
          );

          // Quota registrata, già comunicato questo mese, non comunicabile: nessun indicatore.
          await expect(indicatoreIscrizione(rigaRette(page, pagata))).toHaveCount(0);
          await expect(indicatoreIscrizione(rigaRette(page, giaInviata))).toHaveCount(0);
          await expect(rigaRette(page, senzaCosti).getByText('Costi o email non configurati', { exact: false })).toBeVisible();
          await expect(indicatoreIscrizione(rigaRette(page, senzaCosti))).toHaveCount(0);

          // Anche nella revisione di un mese passato non compare.
          await page.goto(`/admin/rette?mese=${mesePrecedenteRoma()}`);
          await expect(page.getByTestId('iscrizione-da-pagare')).toHaveCount(0);

          // Senza scorrimento orizzontale su desktop; a 360 px la pagina non esce dallo schermo.
          await page.goto('/admin/rette');
          const desktop = await misureScorrimento(page);
          expect(desktop.contenitoreScroll).toBeLessThanOrEqual(desktop.contenitoreLarga);
          await page.setViewportSize({ width: 360, height: 800 });
          const stretto = await misureScorrimento(page);
          expect(stretto.paginaScroll).toBeLessThanOrEqual(stretto.paginaLarga);
          await page.setViewportSize({ width: 1280, height: 720 });
          await nessunaViolazioneA11yGrave(page);
        } finally {
          await eliminaBambinoFixture(db, senzaCosti.id);
        }
      });
    });
  });

  // Indicatore in #443 (testid iscrizione-da-pagare, riepilogo-iscrizione-da-pagare).
  test.fixme('ISC-34: sopra la tabella un riepilogo con lo stesso numero degli indicatori', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null, null, { stato: 'corretto', importo_atteso: 112 }], async () => {
        await page.goto('/admin/rette');
        const indicatori = await contaIndicatori(page);
        expect(indicatori).toBeGreaterThanOrEqual(2);
        const riepilogo = riepilogoIscrizione(page);
        await expect(riepilogo).toHaveText(
          `${indicatori} bambini con iscrizione da pagare: la mail conterrà il promemoria`
        );
        // Non è un link e non è un allarme.
        await expect(riepilogo.getByRole('link')).toHaveCount(0);
        await expect(riepilogo.locator('a')).toHaveCount(0);
        await expect(page.getByRole('alert').filter({ hasText: 'con iscrizione da pagare' })).toHaveCount(0);
        await nessunaViolazioneA11yGrave(page);
      });
    });
  });

  test('ISC-34: singolare e zero bambini (coperti da unit)', async () => {
    // Il numero di bambini già in "Rette" non si controlla (DB condiviso): il testo al
    // singolare/plurale e l'assenza con zero sono in testoRiepilogoIscrizioneDaPagare.
    test.skip(true, 'coperto da lib/comunicazioneRetta.test.ts (testoRiepilogoIscrizioneDaPagare)');
  });

  // Indicatore in #443 (testid iscrizione-da-pagare, riepilogo-iscrizione-da-pagare).
  test.fixme('ISC-35: con la quota a 0 non compare nessun indicatore né riepilogo', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { quota: 0 }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        await expect(rigaRette(page, bambino)).toBeVisible();
        await expect(page.getByTestId('iscrizione-da-pagare')).toHaveCount(0);
        await expect(page.getByTestId('riepilogo-iscrizione-da-pagare')).toHaveCount(0);
        await nessunaViolazioneA11yGrave(page);
      });
    });
  });

  // Indicatore in #443 (testid iscrizione-da-pagare, riepilogo-iscrizione-da-pagare).
  test.fixme('ISC-35: l\'indicatore è solo informativo: non blocca, non cambia il totale, nessun "segna tutti"', async ({ page }) => {
    serveMeseConRetta();
    await conImpostazioniIscrizione(db, { quota: PREZZO_QUOTA }, async () => {
      await conBambiniComunicabili(db, [null], async ([bambino]) => {
        await page.goto('/admin/rette');
        const riga = rigaRette(page, bambino);
        await expect(indicatoreIscrizione(riga)).toBeVisible();
        await expect(totaleRiga(riga)).toHaveText('102,00 €');
        await expect(riga.getByRole('button', { name: 'Invia comunicazione' })).toBeEnabled();
        await expect(page.getByRole('button', { name: /segna.*pagat/i })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Invia comunicazioni' })).toBeEnabled();
      });
    });
  });

  test('ISC-35: quota mancante, luglio e agosto (coperti da unit)', async () => {
    test.skip(true, 'coperto da lib/comunicazioneRetta.test.ts (quotaIscrizioneDaPagare)');
  });

  test("ISC-36: il passaggio d'anno scolastico riporta tutte le quote da pagare (coperto da unit)", async () => {
    // Settembre 2027 non si riproduce in e2e (il mese è quello di oggi).
    test.skip(true, 'coperto da lib/comunicazioneRetta.test.ts (quotaIscrizioneDaPagare, calcolaPromemoriaIscrizione)');
  });

  async function confermaSenzaInviareDa(page: import('@playwright/test').Page, bambino: BambinoFixture) {
    await page.goto('/admin/rette');
    await confermaSenzaInviare(page, bambino);
  }

  test('accesso negato a chi non è admin', async ({ browser }) => {
    for (const ruolo of ['maestra', 'assistente', 'genitore'] as const) {
      test.skip(!hasCredenziali(ruolo), `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);
      const stato = statoAutenticazione(ruolo);
      test.skip(!stato, `sessione non disponibile per ${ruolo}`);

      const context = await browser.newContext({ storageState: stato });
      const page = await context.newPage();
      await page.goto('/admin/rette');
      await page.waitForURL('/dashboard', { timeout: 20_000 });
      await page.goto('/admin/rette/template');
      await page.waitForURL('/dashboard', { timeout: 20_000 });
      await context.close();
    }
  });
});
