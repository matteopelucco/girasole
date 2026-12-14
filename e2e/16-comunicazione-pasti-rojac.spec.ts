// Requisito: specs/16 - comunicazione-pasti-rojac.md
//
// ATTENZIONE — a differenza degli altri file e2e di questo progetto,
// questi test NON premono mai "Conferma" nel riquadro di comunicazione
// pasti. Il motivo: la comunicazione è UNA sola al giorno per l'INTERO
// asilo (non per singola classe) e blocca la modifica dei pasti per la
// maestra in ogni classe per il resto della giornata — se il test
// automatizzato la attivasse davvero, romperebbe per il resto della
// giornata ogni altro test e2e che scrive pasti sullo stesso progetto
// Supabase di test (es. 06-controllo-consistenza.spec.ts,
// 14-segna-pasto.spec.ts). I test qui verificano quindi solo: che il
// pulsante e il riquadro di conferma mostrino le informazioni corrette
// (numero pasti, telefono Rojac, data) e che "Annulla" non registri
// nulla; più il blocco quando manca la presenza di qualche bambino (non
// registra nulla, si limita a verificare l'assenza del pulsante). Gli
// scenari che presuppongono una comunicazione già avvenuta
// (blocco per la maestra, override admin, sezione nel report) si
// attivano solo se qualcuno l'ha già confermata manualmente in
// precedenza nello stesso giorno (test.skip altrimenti) — copertura
// completa richiede quindi ANCHE una verifica manuale una tantum del
// click "Conferma", vedi docs/tasks-archivio.md.
//
// Eccezione (issue #177): gli scenari dell'ADMIN e del REPORT non dipendono
// da "oggi". L'admin può aprire e comunicare una data PASSATA, che non
// disturba nessuno: lì i test preparano da soli una data già comunicata
// (e2e/giornata-comunicata.ts, senza premere "Conferma" e senza email) e la
// verificano sempre, senza saltare. Gli scenari della MAESTRA invece
// richiedono la comunicazione di OGGI (la maestra scrive solo oggi): restano
// saltati finché qualcuno non l'ha fatta a mano, con il motivo scritto nel
// messaggio del salto.
//
// Lo stesso vale per i nuovi scenari sul blocco di Assente/Malattia dopo
// la comunicazione (issue #100): per la maestra si verificano solo se oggi i
// pasti sono già stati comunicati, altrimenti si saltano. Il box di
// comunicazione sta in cima alla schermata unica "Presenze e pasti"
// (specs/10).
//
// Anteprima e conferma della mail giornaliera (issue #457): la CI non scrive
// MAI al vero Rojac. Il job e2e imposta EMAIL_DRY_RUN=1 (invio simulato:
// lib/email.ts non chiama Resend) e ROJAC_EMAIL_DESTINATARIO=
// rojac-e2e@example.com (indirizzo fittizio): anche se la simulazione venisse
// tolta, nessuna mail raggiungerebbe un destinatario reale. In più qui la
// conferma si preme solo su DATE PASSATE (admin, mai oggi), dove la mail a
// Rojac per costruzione non parte (esito "data_passata"). Gli scenari che
// richiedono la mail di OGGI (inviata, fallita) o l'indirizzo non configurato
// non si possono provocare senza comunicare oggi o toccare l'ambiente del
// server: sono coperti da unit test (lib/mailGiornalieraRojac.test.ts) e, per
// ciò che è visibile, dal messaggio "pasti comunicati" su una data passata
// con l'esito registrato.
//
// Dati propri (issue #229): i due test che costruiscono da sé lo stato
// (bloccato per presenza mancante; pasto "sì" su un bambino assente) usano
// un bambino creato apposta (fixture `bambino`, e2e/fixture-bambino.ts) ed
// eliminato a fine test. Gli altri, che verificano il box di conferma o lo
// stato "già comunicato", leggono lo stato GLOBALE della giornata (tutti i
// bambini dell'asilo: la comunicazione è una sola, irreversibile, e qui non
// la si fa mai): non possono avere dati propri e per questo il file resta nel
// progetto 'chromium-stato-condiviso' (playwright.config.ts). In
// particolare "Conferma pasti" compare solo se TUTTI i bambini hanno la
// presenza segnata: non quello dei test che girano in parallelo con un
// proprio bambino fixture, quindi il test del riquadro di conferma si salta
// se in quel momento il pulsante non c'è.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './fixture-bambino';
import {
  chiudiPopupErrore,
  clickEAttendiAzione,
  dataOggiRoma,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  popupErrore,
  statoAutenticazione,
  verificaFocusTrattenuto,
} from './helpers';
import {
  completaPresenze,
  DATA_PASSATA_COMUNICATA,
  preparaGiornoPassatoComunicato,
  segnaPresenteConPasto,
} from './giornata-comunicata';
import { testoEsitoMailRojac, type EsitoMailRojac } from '../lib/emailPastiRojac';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CLASSE_ATTIVO,
  apriGiornata,
  bannerPastiComunicati,
  bottoneConfermaNellaFinestra,
  bottoneConfermaPasti,
  bottonePasto,
  bottonePastoSiSelezionato,
  bottonePresenza,
  campoNota,
  cardBambini,
  cardBambino,
  cardConPulsante,
  colonnaPasto,
  colonnaPresenza,
  etichettaPastoAssente,
  etichettaPastoMalattia,
  finestraConfermaPasti,
  segnaAssenteOMalattia,
  segnaStato,
} from './pagina-giornata';

const SPIEGAZIONE_BLOCCO = 'Pasto già comunicato a Rojac';

// Card dei bambini con pasto (in sola lettura, dopo la comunicazione)
// uguale a `testoPasto` ("Sì", "No" o "Non ancora segnato") e presenza
// non ancora "assente"/"malattia" (nessuna etichetta nella sezione Pasto).
function cardConPasto(page: Page, testoPasto: string): Locator {
  return cardBambini(page)
    .filter({ has: colonnaPasto(page).getByText(testoPasto, { exact: true }) })
    .filter({ hasNot: etichettaPastoAssente(page) })
    .filter({ hasNot: etichettaPastoMalattia(page) });
}

// Motivo del salto degli scenari della maestra che richiedono i pasti di OGGI
// già comunicati. Non si comunica mai "oggi" nei test: non si può annullare e
// bloccherebbe i pasti di tutto l'asilo per il resto della giornata (#177).
const MOTIVO_SALTO_OGGI_NON_COMUNICATO =
  "Saltato di proposito: la maestra può lavorare solo sulla data di oggi, e comunicare i pasti di oggi non si può annullare e bloccherebbe l'intero asilo per la giornata. Il test parte solo se qualcuno ha già comunicato i pasti di oggi a mano.";

async function saltaSeNonComunicato(page: Page) {
  const banner = bannerPastiComunicati(page);
  test.skip((await banner.count()) === 0, MOTIVO_SALTO_OGGI_NON_COMUNICATO);
}

const TELEFONO_ROJAC = '0331 955630';

test.describe('16 — Comunicazione pasti a Rojac', () => {
  test.describe('come maestra, sulla data odierna', () => {
    test.use({ storageState: statoAutenticazione('maestra') });

    test.beforeEach(async ({ page }) => {
      test.skip(!hasCredenziali('maestra'), 'richiede E2E_MAESTRA_EMAIL/PASSWORD');
      await apriGiornata(page, dataOggiRoma());
    });

    test('se manca la presenza di qualche bambino, il pulsante "Conferma pasti" non compare e viene mostrato un messaggio con l\'elenco dei bambini, con scorciatoie alle loro card', async ({
      page,
      bambino,
    }) => {
      // Il bambino fixture è appena creato e senza presenza: oggi è lui a
      // far scattare il blocco. Si riapre la pagina perché lo mostri.
      await apriGiornata(page, dataOggiRoma());
      await expect(cardBambino(page, bambino)).toBeVisible();
      const messaggioBloccato = page.getByText('Non puoi ancora comunicare i pasti', { exact: false });
      test.skip(
        (await messaggioBloccato.count()) === 0,
        'Saltato: i pasti di oggi sono già stati comunicati (a mano), quindi il blocco per presenza mancante non si vede più.'
      );

      await expect(messaggioBloccato).toBeVisible();
      await expect(bottoneConfermaPasti(page)).toHaveCount(0);

      // Il numero citato nel messaggio deve corrispondere al numero di
      // nomi elencati subito sotto (specs/16, "vedo l'elenco con nome e
      // cognome di ciascun bambino a cui manca la presenza").
      const testoMessaggio = (await messaggioBloccato.textContent()) ?? '';
      const numeroAtteso = Number(testoMessaggio.match(/(\d+)/)?.[1] ?? 0);
      const elencoBambini = page.getByRole('list', { name: 'Bambini senza presenza' }).getByRole('listitem');
      await expect(elencoBambini).toHaveCount(numeroAtteso);

      // Niente più "Vai alle presenze" (la schermata è la stessa): i nomi
      // dei bambini con la card in questa pagina sono ancore alla card.
      await expect(page.getByRole('link', { name: 'Vai alle presenze' })).toHaveCount(0);
      // Il bambino fixture (senza presenza) è nell'elenco, con l'ancora
      // alla sua card.
      const ancora = page
        .getByRole('list', { name: 'Bambini senza presenza' })
        .getByRole('link', { name: bambino.nomeCompleto });
      await expect(ancora).toHaveCount(1);
      const href = (await ancora.getAttribute('href')) ?? '';
      expect(href).toBe(`#bambino-${bambino.id}`);
      await expect(page.locator(`li${href}`)).toHaveCount(1);

      await nessunaViolazioneA11yGrave(page);
    });

    // Issue #186: pasto "sì" su un bambino assente (pasti > presenti). Da
    // maestra non si crea più (l'app avvisa e azzera il pasto, specs/13):
    // lo crea l'assistente, che non vede i pasti, in un contesto di
    // browser a parte. Il test riporta il bambino a "presente" per verificare
    // che l'incoerenza sparisca (il bambino fixture è poi eliminato).
    test('se un bambino ha il pasto "sì" ma è assente, "Conferma pasti" non compare e il messaggio elenca il bambino con il motivo', async ({
      page,
      browser,
      bambino,
    }) => {
      test.skip(!hasCredenziali('assistente'), 'richiede E2E_ASSISTENTE_EMAIL/PASSWORD');
      await apriGiornata(page, dataOggiRoma());
      const card = await cardConPulsante(page, bambino, 'Pasto', 'Sì');
      const nome = bambino.nomeCompleto;

      await segnaStato(page, bottonePresenza(card, 'Presente'));
      await segnaStato(page, bottonePasto(card, 'Sì'));
      await expect(bottonePasto(card, 'Sì')).toHaveClass(CLASSE_ATTIVO.pastoSi);

      const contestoAssistente = await browser.newContext({ storageState: statoAutenticazione('assistente') });
      try {
        const paginaAssistente = await contestoAssistente.newPage();
        await apriGiornata(paginaAssistente, dataOggiRoma());
        const cardAssistente = cardBambino(paginaAssistente, bambino);
        await expect(cardAssistente).toBeVisible();
        await segnaAssenteOMalattia(paginaAssistente, colonnaPresenza(cardAssistente), 'Assente');

        await apriGiornata(page, dataOggiRoma());
        await expect(page.getByText(/bambin\w+ ha(nno)? dati incoerenti/)).toBeVisible();
        const elenco = page.getByRole('list', { name: 'Bambini con dati incoerenti' });
        const voce = elenco.getByRole('listitem').filter({ hasText: nome });
        await expect(voce).toContainText('Pasto segnato "sì" ma il bambino risulta assente.');
        // La card è in questa pagina: il nome è un link alla sua card.
        await expect(voce.getByRole('link', { name: nome })).toBeVisible();
        await expect(bottoneConfermaPasti(page)).toHaveCount(0);
        await nessunaViolazioneA11yGrave(page);
      } finally {
        await contestoAssistente.close();
        // Ripristino: Presente è sempre consentito (anche se il test è fallito a metà).
        await apriGiornata(page, dataOggiRoma());
        await segnaStato(page, bottonePresenza(cardBambino(page, bambino), 'Presente'));
      }

      await expect(page.getByRole('list', { name: 'Bambini con dati incoerenti' })).toHaveCount(0);
    });

    test('il riquadro di conferma mostra numero pasti, telefono Rojac e data; "Annulla" non registra nulla', async ({
      page,
    }) => {
      const bottoneConferma = bottoneConfermaPasti(page);
      test.skip(
        (await bottoneConferma.count()) === 0,
        'Saltato: il pulsante "Conferma pasti" compare solo se TUTTI i bambini dell\'asilo hanno la presenza di oggi, e altri test creano bambini senza presenza nello stesso momento (oppure i pasti di oggi sono già comunicati). Il test non conferma mai nulla.'
      );

      await bottoneConferma.click();
      const finestra = finestraConfermaPasti(page);
      await expect(finestra).toBeVisible();
      await expect(finestra.getByText(TELEFONO_ROJAC, { exact: false }).first()).toBeVisible();
      await expect(finestra.getByText(/\d+ pasti/, { exact: false }).first()).toBeVisible();

      await finestra.getByRole('button', { name: 'Annulla' }).click();
      await expect(finestra).toHaveCount(0);
      await expect(bottoneConfermaPasti(page)).toBeVisible();
      await expect(bottoneConfermaPasti(page)).toBeFocused();
      await expect(bannerPastiComunicati(page)).toHaveCount(0);

      await nessunaViolazioneA11yGrave(page);
    });

    test('se i pasti di oggi sono già comunicati, il blocco vale per ogni classe della maestra', async ({ page }) => {
      const banner = bannerPastiComunicati(page);
      test.skip((await banner.count()) === 0, MOTIVO_SALTO_OGGI_NON_COMUNICATO);
      await expect(banner).toBeVisible();

      // Navigazione a 2 livelli (specs/12): tutte le classi della maestra
      // sono nella stessa pagina, quindi il blocco si verifica una volta
      // sola su tutti i bambini visibili.
      test.skip((await cardBambini(page).count()) === 0, 'nessun bambino per questo account');
      await expect(page.getByRole('button', { name: 'Sì', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'No', exact: true })).toHaveCount(0);
      // Il "Salva nota" della presenza resta; la sezione Pasto non ne ha
      // (issue #109).
      await expect(colonnaPasto(page).getByRole('button', { name: 'Salva nota' })).toHaveCount(0);

      await nessunaViolazioneA11yGrave(page);
    });

    test('dopo la comunicazione la maestra non può segnare Assente o Malattia un bambino con pasto "sì"', async ({
      page,
    }) => {
      await saltaSeNonComunicato(page);
      const card = cardConPasto(page, 'Sì').first();
      test.skip((await card.count()) === 0, 'nessun bambino visibile con pasto "sì" e presenza non assente/malattia');

      const presenza = colonnaPresenza(card);
      await expect(bottonePresenza(card, 'Assente')).toBeDisabled();
      await expect(bottonePresenza(card, 'Malattia')).toBeDisabled();
      await expect(presenza.getByText(SPIEGAZIONE_BLOCCO)).toBeVisible();
      // Presente, Pre-asilo, Post-asilo e la nota restano disponibili.
      await expect(bottonePresenza(card, 'Presente')).toBeEnabled();
      await expect(bottonePresenza(card, 'Pre-asilo')).toBeEnabled();
      await expect(bottonePresenza(card, 'Post-asilo')).toBeEnabled();
      await expect(campoNota(card)).toBeEditable();

      await nessunaViolazioneA11yGrave(page);
    });

    test('dopo la comunicazione un bambino senza pasto "sì" può ancora essere segnato Assente o Malattia', async ({
      page,
    }) => {
      await saltaSeNonComunicato(page);
      let card = cardConPasto(page, 'No').first();
      if ((await card.count()) === 0) card = cardConPasto(page, 'Non ancora segnato').first();
      test.skip((await card.count()) === 0, 'nessun bambino visibile con pasto "no" o non segnato');

      const presenza = colonnaPresenza(card);
      await expect(bottonePresenza(card, 'Assente')).toBeEnabled();
      await expect(bottonePresenza(card, 'Malattia')).toBeEnabled();
      await expect(presenza.getByText(SPIEGAZIONE_BLOCCO)).toHaveCount(0);
    });
  });

  // Gli scenari dell'admin e del report girano su una data PASSATA già
  // comunicata (issue #177): niente "oggi", niente conferma da premere.
  test.describe('come admin, su una data passata già comunicata', () => {
    test.use({ storageState: statoAutenticazione('admin') });

    test("l'admin vede comunque il messaggio, e può sempre modificare i pasti", async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
      await preparaGiornoPassatoComunicato(adminDb!, bambino);

      await apriGiornata(page, DATA_PASSATA_COMUNICATA);
      await expect(bannerPastiComunicati(page)).toBeVisible();
      await expect(bottoneConfermaPasti(page)).toHaveCount(0);

      // Il pasto del bambino fixture è "sì" e i pulsanti restano attivi.
      const card = cardBambino(page, bambino);
      await expect(card).toBeVisible();
      await expect(bottonePasto(card, 'Sì')).toBeEnabled();
      await expect(bottonePasto(card, 'No')).toBeEnabled();
      await expect(bottonePasto(card, 'Sì')).toHaveClass(CLASSE_ATTIVO.pastoSi);

      await nessunaViolazioneA11yGrave(page);
    });

    test("l'admin può segnare Assente o Malattia anche dopo la comunicazione", async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
      await preparaGiornoPassatoComunicato(adminDb!, bambino);

      await apriGiornata(page, DATA_PASSATA_COMUNICATA);
      await expect(bannerPastiComunicati(page)).toBeVisible();
      // Il bambino fixture è presente con pasto "sì": per la maestra sarebbe
      // bloccato, per l'admin no. Per l'admin la sezione Pasto resta
      // modificabile: il pasto "sì" è il pulsante "Sì" evidenziato.
      const card = cardBambino(page, bambino);
      await expect(bottonePastoSiSelezionato(card)).toHaveCount(1);

      const presenza = colonnaPresenza(card);
      await expect(bottonePresenza(card, 'Assente')).toBeEnabled();
      await expect(bottonePresenza(card, 'Malattia')).toBeEnabled();
      await expect(presenza.getByText(SPIEGAZIONE_BLOCCO)).toHaveCount(0);
    });
  });

  // Anteprima e conferma della mail giornaliera (#457), sempre su date
  // PASSATE proprie, mai su oggi: la conferma comunica davvero i pasti della
  // data (irreversibile) ma la mail a Rojac non parte (esito "data_passata").
  // Ogni test che conferma ha la sua data; gli altri si fermano all'anteprima.
  test.describe('come admin, anteprima della mail giornaliera su una data passata', () => {
    test.use({ storageState: statoAutenticazione('admin') });

    const DATA_ANTEPRIMA = '2025-03-13';
    const DATA_CONFERMA = '2025-03-14';
    const DATA_DATA_PASSATA = '2025-03-10';
    const DATA_IMPRONTA = '2025-03-11';

    test.beforeEach(() => {
      test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
    });

    // Prepara la data (bambino fixture presente con pasto "sì" e nota, tutti
    // gli altri bambini attivi presenti) e apre l'anteprima. Si riprova se un
    // altro test crea nel frattempo un bambino senza presenza su quella data
    // (il pulsante non compare).
    async function apriAnteprima(
      page: Page,
      db: SupabaseClient,
      bambino: Parameters<typeof segnaPresenteConPasto>[1],
      data: string,
      nota: string | null
    ): Promise<Locator> {
      await segnaPresenteConPasto(db, bambino, data, nota);
      await expect(async () => {
        await completaPresenze(db, data);
        await apriGiornata(page, data);
        await expect(bottoneConfermaPasti(page)).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 30_000 });
      await bottoneConfermaPasti(page).click();
      const finestra = finestraConfermaPasti(page);
      await expect(finestra).toBeVisible();
      return finestra;
    }

    async function comunicata(db: SupabaseClient, data: string): Promise<boolean> {
      const { data: riga } = await db.from('pasti_comunicati').select('data').eq('data', data).maybeSingle();
      return riga !== null;
    }

    test("'Conferma pasti' apre l'anteprima della mail con destinatario, oggetto, elenco per classe con nota, totali e telefono di Rojac", async ({
      page,
      adminDb,
      bambino,
    }) => {
      const nota = `senza glutine ${Date.now()}`;
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_ANTEPRIMA, nota);

      await expect(finestra.getByText(TELEFONO_ROJAC, { exact: false }).first()).toBeVisible();
      // I totali stanno in un elenco proprio (il corpo della mail, dal modello,
      // può ripeterli: per questo il selettore è ristretto all'elenco).
      const totali = finestra.getByRole('list', { name: 'Totali dei pasti' });
      await expect(totali).toContainText('Pasti bambini:');
      await expect(totali).toContainText('Pasti insegnanti:');
      await expect(totali).toContainText('Totale pasti:');
      await expect(finestra.getByText('Oggetto', { exact: true })).toBeVisible();

      // Destinatario: l'indirizzo di Rojac (fittizio in CI) oppure l'avviso.
      const rojac = process.env.ROJAC_EMAIL_DESTINATARIO?.trim();
      await expect(finestra.getByText(rojac || 'indirizzo di Rojac non configurato', { exact: false }).first()).toBeVisible();

      // Il bambino fixture è nell'elenco con "nome + iniziale cognome" (o più
      // lettere se ha omonimi nella classe) e con la sua nota.
      const corpo = finestra.locator('dd').filter({ hasText: nota });
      await expect(corpo).toHaveCount(1);
      await expect(corpo).toContainText(/Fixture E\w*\.?/);
      await expect(corpo).toContainText(`(${nota})`);
      // Nessun cognome intero del bambino (E2eFx...): è abbreviato.
      await expect(corpo).not.toContainText(bambino.cognome);

      // Annullare non registra nulla.
      await finestra.getByRole('button', { name: 'Annulla' }).click();
      await expect(bannerPastiComunicati(page)).toHaveCount(0);
      expect(await comunicata(adminDb!, DATA_ANTEPRIMA)).toBe(false);
    });

    test("l'anteprima trattiene il focus, Esc la chiude senza registrare nulla e il focus torna a 'Conferma pasti'", async ({
      page,
      adminDb,
      bambino,
    }) => {
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_ANTEPRIMA, null);
      await verificaFocusTrattenuto(page, finestra);

      await page.keyboard.press('Escape');
      await expect(finestra).toHaveCount(0);
      await expect(bottoneConfermaPasti(page)).toBeFocused();
      await expect(bannerPastiComunicati(page)).toHaveCount(0);
      expect(await comunicata(adminDb!, DATA_ANTEPRIMA)).toBe(false);
    });

    test("l'anteprima non ha violazioni di accessibilità gravi", async ({ page, adminDb, bambino }) => {
      await apriAnteprima(page, adminDb!, bambino, DATA_ANTEPRIMA, 'senza uova');
      await nessunaViolazioneA11yGrave(page);
    });

    test('confermare registra la comunicazione e mostra il messaggio "pasti comunicati" con l\'esito della mail', async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(await comunicata(adminDb!, DATA_CONFERMA), 'Saltato: la data di prova è già stata comunicata in un giro precedente (si azzera con il reset del DB di test).');
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_CONFERMA, 'nota di prova');

      await clickEAttendiAzione(page, bottoneConfermaNellaFinestra(finestra));
      await expect(finestra).toHaveCount(0);
      await expect(bannerPastiComunicati(page)).toBeVisible();
      await expect(bottoneConfermaPasti(page)).toHaveCount(0);

      // Il numero registrato conta solo i bambini (almeno il bambino fixture).
      await expect
        .poll(async () => {
          const { data } = await adminDb!.from('pasti_comunicati').select('numero_pasti').eq('data', DATA_CONFERMA).maybeSingle();
          return data?.numero_pasti ?? 0;
        })
        .toBeGreaterThanOrEqual(1);
      await expect(bannerPastiComunicati(page)).toContainText('Mail a Rojac:');
      await nessunaViolazioneA11yGrave(page);
    });

    test('data passata: la comunicazione si registra, la mail a Rojac non parte e l\'anteprima lo dice', async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(await comunicata(adminDb!, DATA_DATA_PASSATA), 'Saltato: la data di prova è già stata comunicata in un giro precedente.');
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_DATA_PASSATA, null);
      await expect(finestra.getByText('la mail a Rojac non parte', { exact: false })).toBeVisible();

      await clickEAttendiAzione(page, bottoneConfermaNellaFinestra(finestra));
      await expect(bannerPastiComunicati(page)).toContainText(testoEsitoMailRojac('data_passata'));
      const { data: riga } = await adminDb!
        .from('invii_mail_giornaliera_rojac')
        .select('esito')
        .eq('data', DATA_DATA_PASSATA)
        .maybeSingle();
      expect(riga?.esito).toBe('data_passata');
    });

    test('se i dati cambiano dopo l\'anteprima la conferma non registra nulla e chiede di rileggere', async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(await comunicata(adminDb!, DATA_IMPRONTA), 'Saltato: la data di prova è già stata comunicata in un giro precedente.');
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_IMPRONTA, 'nota prima');

      // Nel frattempo qualcun altro cambia la nota pasto del bambino.
      const notaNuova = `nota dopo ${Date.now()}`;
      const { error } = await adminDb!
        .from('pasti')
        .update({ note: notaNuova })
        .eq('bambino_id', bambino.id)
        .eq('data', DATA_IMPRONTA);
      expect(error).toBeNull();

      await bottoneConfermaNellaFinestra(finestra).click();
      const popup = popupErrore(page, 'Pasti non comunicati');
      await expect(popup).toContainText("I dati sono cambiati: rileggi l'anteprima");
      await chiudiPopupErrore(popup);

      // Nessuna comunicazione né esito registrati.
      expect(await comunicata(adminDb!, DATA_IMPRONTA)).toBe(false);
      const { data: esito } = await adminDb!.from('invii_mail_giornaliera_rojac').select('esito').eq('data', DATA_IMPRONTA);
      expect(esito ?? []).toHaveLength(0);

      // Rileggendo l'anteprima si vede il contenuto aggiornato.
      await page.reload();
      await bottoneConfermaPasti(page).click();
      await expect(finestraConfermaPasti(page).locator('dd').filter({ hasText: notaNuova })).toHaveCount(1);
    });

    // Prepara su DATA_PASSATA_COMUNICATA (già comunicata, senza passare
    // dall'azione dell'app) un esito registrato; se c'è già una riga, la usa.
    async function esitoRegistrato(db: SupabaseClient, bambino: Parameters<typeof segnaPresenteConPasto>[1]): Promise<EsitoMailRojac> {
      await preparaGiornoPassatoComunicato(db, bambino);
      const letto = () => db.from('invii_mail_giornaliera_rojac').select('esito').eq('data', DATA_PASSATA_COMUNICATA).maybeSingle();
      const { data: esistente } = await letto();
      if (esistente) return esistente.esito as EsitoMailRojac;
      const { data: utente } = await db.auth.getUser();
      const { error } = await db
        .from('invii_mail_giornaliera_rojac')
        .insert({ data: DATA_PASSATA_COMUNICATA, esito: 'fallita', registrato_da: utente.user!.id });
      // Un altro worker può averla scritta nel frattempo: si rilegge.
      if (error && error.code !== '23505') throw new Error(`Esito di prova non registrato: ${error.message}`);
      return ((await letto()).data?.esito ?? 'fallita') as EsitoMailRojac;
    }

    test('il messaggio "pasti comunicati" riporta l\'esito della mail a Rojac', async ({ page, adminDb, bambino }) => {
      const esito = await esitoRegistrato(adminDb!, bambino);
      await apriGiornata(page, DATA_PASSATA_COMUNICATA);
      await expect(bannerPastiComunicati(page)).toContainText(`Mail a Rojac: ${testoEsitoMailRojac(esito)}`);
      await nessunaViolazioneA11yGrave(page);
    });

    test('invio fallito: la comunicazione resta e il messaggio ha un avviso evidente con il telefono di Rojac', async ({
      page,
      adminDb,
      bambino,
    }) => {
      const esito = await esitoRegistrato(adminDb!, bambino);
      test.skip(esito !== 'fallita', `Saltato: su questa data l'esito registrato è "${esito}", non "fallita" (l'invio fallito vero non si può provocare in e2e senza comunicare oggi).`);
      await apriGiornata(page, DATA_PASSATA_COMUNICATA);
      await expect(bannerPastiComunicati(page)).toBeVisible();
      const avviso = page.getByRole('alert').filter({ hasText: 'La mail a Rojac non è partita' });
      await expect(avviso).toContainText(TELEFONO_ROJAC);
      await nessunaViolazioneA11yGrave(page);
    });

    test("indirizzo di Rojac non configurato: l'anteprima lo segnala e si può comunque confermare", async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(
        !!process.env.ROJAC_EMAIL_DESTINATARIO?.trim(),
        'Saltato di proposito: il job e2e configura un indirizzo fittizio di Rojac (ROJAC_EMAIL_DESTINATARIO), e senza non c\'è modo di provocare il caso senza toccare l\'ambiente del server. Il test parte solo dove la variabile manca.'
      );
      const finestra = await apriAnteprima(page, adminDb!, bambino, DATA_ANTEPRIMA, null);
      await expect(finestra.getByText('indirizzo di Rojac non configurato', { exact: false }).first()).toBeVisible();
      await expect(bottoneConfermaNellaFinestra(finestra)).toBeEnabled();
    });
  });

  test.describe('report a schermo', () => {
    test.use({ storageState: statoAutenticazione('maestra') });

    test('la sezione "Comunicazione pasti" compare nel report giornaliero di una data con i pasti comunicati', async ({
      page,
      adminDb,
      bambino,
    }) => {
      test.skip(!hasCredenziali('maestra'), 'richiede E2E_MAESTRA_EMAIL/PASSWORD');
      await preparaGiornoPassatoComunicato(adminDb!, bambino);

      await page.goto(`/dashboard/report?tipo=giornaliero&periodo=${DATA_PASSATA_COMUNICATA}`);
      await expect(page.getByRole('heading', { name: 'Comunicazione pasti' })).toBeVisible();
      await expect(page.getByText(/pasti \(.+\)/).first()).toBeVisible();
      await expect(page.getByText(/^Totale del periodo: \d+ pasti$/)).toBeVisible();

      await nessunaViolazioneA11yGrave(page);
    });
  });
});
