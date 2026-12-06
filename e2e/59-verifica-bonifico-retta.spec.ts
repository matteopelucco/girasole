// Requisito: specs/59 - verifica-bonifico-retta.md
//
// La verifica del bonifico si fa in "Pagamenti bambino" (issue #417), nella
// finestra "Gestisci" del mese (issue #435); in "Rette" resta lo stato in sola
// lettura con il link "Verifica". Ogni test usa il suo
// bambino fixture (e2e/fixture-bambino.ts) e inserisce direttamente nel DB di
// test la comunicazione già inviata (login admin con la chiave anon, RLS come
// l'app): niente email, quindi nessun test si salta per Resend. La comunicazione
// sparisce con il bambino (ON DELETE CASCADE).
import type { Locator, Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { accediComeAdminDb, test, expect, type BambinoFixture } from './fixture-bambino';
import { PREZZI_INIZIALI, ripristinaPrezzi, salvaPrezziOriginali, scriviPrezzi, type Prezzi } from './fixture-prezzi';
import {
  clickEAttendiAzione,
  credenziali,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  statoAutenticazione,
  verificaFocusTrattenuto,
} from './helpers';
import { meseCorrenteRoma, rigaRette } from './pagina-gettoni-retta';
import {
  annoRiferimentoRoma,
  apriGestioneMese,
  apriGestioneQuota,
  campoNota,
  cellaStato,
  finestraGestione,
  finestraImportoDiverso,
  inserisciComunicazioneDaVerificare,
  inserisciQuota,
  leggiQuote,
  marcaImportoDiverso,
  marcaQuotaImportoDiverso,
  pagamentiBambinoUrl,
  rigaMese,
  rigaQuota,
} from './pagina-pagamenti-bambino';

test.describe('59 — Verifica del bonifico di una retta', () => {
  test.use({ storageState: statoAutenticazione('admin') });

  test.beforeEach(async () => {
    test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
  });

  const MESE = meseCorrenteRoma();

  test('una comunicazione appena inviata è in attesa di verifica + accessibilità', async ({ page, bambino, adminDb }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE);
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);

    await expect(riga.getByText('Bonifico da verificare')).toBeVisible();
    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toBeVisible();
    await expect(riga.getByRole('button', { name: 'Importo diverso' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  test('in "Rette" lo stato del bonifico è in sola lettura con un link "Verifica"', async ({
    page,
    bambino,
    adminDb,
  }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE);
    await page.goto('/admin/rette');
    const riga = rigaRette(page, bambino);
    await expect(riga.getByText(/Inviata il/)).toBeVisible();

    await expect(riga.getByText('Bonifico da verificare')).toBeVisible();
    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toHaveCount(0);
    await expect(riga.getByRole('button', { name: 'Importo diverso' })).toHaveCount(0);
    await expect(riga.getByRole('button', { name: 'Annulla verifica' })).toHaveCount(0);

    // Con il bonifico ancora in attesa "Annulla invio" c'è (specs/56).
    await expect(riga.getByRole('button', { name: 'Annulla invio' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);

    await riga.getByRole('link', { name: `Verifica il bonifico di ${bambino.nomeCompleto}` }).click();
    await page.waitForURL(new RegExp(`${bambino.id}.*#mese-${MESE}`));
    await expect(page.getByRole('heading', { name: bambino.nomeCompleto, level: 2, exact: true })).toBeVisible();
    // La finestra "Gestisci" del mese è già aperta.
    await expect(finestraGestione(page, bambino, MESE).getByText('Bonifico da verificare')).toBeVisible();
  });

  test('marcare un bonifico come corretto', async ({ page, bambino, adminDb }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE, { retta_mensile: 120 });
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Bonifico corretto' }).click();

    await expect(riga.getByText('Bonifico ricevuto (importo corretto)', { exact: false })).toBeVisible({
      timeout: 20_000,
    });
    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toHaveCount(0);

    // Nessun credito/debito generato: la scheda del bambino non ne mostra.
    await page.goto(`/admin/bambini/${bambino.id}`);
    await expect(page.getByText(/Debito di|Credito di/)).toHaveCount(0);
  });

  test('marcare un bonifico con importo diverso genera un credito/debito', async ({ page, bambino, adminDb }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE, { retta_mensile: 130, totale: 132 });
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    await marcaImportoDiverso(page, riga, bambino, '100', 'Bonifico incompleto, il resto arriverà il mese prossimo');

    await expect(riga.getByText('Bonifico ricevuto (importo diverso)', { exact: false })).toBeVisible();
    await expect(riga).toContainText('100,00');
    await expect(riga).toContainText('132,00');

    // La differenza (132 - 100 = 32, un debito) è confluita come credito/debito
    // "da conteggiare" sulla scheda del bambino.
    await page.goto(`/admin/bambini/${bambino.id}`);
    await expect(page.getByText('Debito di 32,00', { exact: false })).toBeVisible();
    await expect(page.getByText('Bonifico incompleto, il resto arriverà il mese prossimo', { exact: false })).toBeVisible();
  });

  test('la nota è obbligatoria per un importo diverso', async ({ page, bambino, adminDb }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE);
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    await riga.getByRole('button', { name: 'Importo diverso' }).click();

    const popup = finestraImportoDiverso(page, bambino);
    await popup.getByLabel('Importo ricevuto (€)').fill('50');
    // Nota lasciata vuota: la validazione JS (VerificaBonifico.tsx) blocca
    // l'invio, nessuna richiesta arriva al server.
    await popup.getByRole('button', { name: 'Conferma' }).click();
    await expect(popup.getByText('Scrivi una nota che spieghi la differenza.')).toBeVisible();
    await expect(riga.getByText('Bonifico ricevuto (importo diverso)', { exact: false })).toHaveCount(0);
  });

  // Finestre di dialogo (components/ui/finestra.tsx, issue #342): Esc, focus
  // trattenuto e focus restituito sulla finestra "Importo diverso".
  async function apriImportoDiverso(page: Page, bambino: BambinoFixture, adminDb: SupabaseClient) {
    await inserisciComunicazioneDaVerificare(adminDb, bambino, MESE);
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    const apri = riga.getByRole('button', { name: 'Importo diverso' });
    await apri.click();
    const popup = finestraImportoDiverso(page, bambino);
    await expect(popup).toBeVisible();
    return { riga, apri, popup };
  }

  test('Esc chiude la finestra "Importo diverso" senza registrare nulla', async ({ page, bambino, adminDb }) => {
    const { riga, popup } = await apriImportoDiverso(page, bambino, adminDb!);
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    // Si chiude solo "Importo diverso": "Gestisci" resta aperta.
    await expect(riga).toBeVisible();
    await expect(riga.getByText('Bonifico da verificare')).toBeVisible();
  });

  test('la finestra "Importo diverso" trattiene il focus', async ({ page, bambino, adminDb }) => {
    const { popup } = await apriImportoDiverso(page, bambino, adminDb!);
    await verificaFocusTrattenuto(page, popup);
  });

  test('chiudendo la finestra "Importo diverso" il focus torna al pulsante', async ({ page, bambino, adminDb }) => {
    const { apri, popup } = await apriImportoDiverso(page, bambino, adminDb!);
    await popup.getByRole('button', { name: 'Annulla' }).click();
    await expect(popup).toHaveCount(0);
    await expect(apri).toBeFocused();

    await apri.click();
    await expect(popup).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(apri).toBeFocused();
  });

  test('un bonifico già verificato mostra solo lo stato, "Annulla verifica" e nasconde "Annulla invio"', async ({
    page,
    bambino,
    adminDb,
  }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE);
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Bonifico corretto' }).click();
    await expect(riga.getByText('Bonifico ricevuto (importo corretto)', { exact: false })).toBeVisible({
      timeout: 20_000,
    });

    await expect(riga.getByRole('button', { name: 'Importo diverso' })).toHaveCount(0);
    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toHaveCount(0);
    await expect(riga.getByRole('button', { name: 'Annulla verifica' })).toBeVisible();

    // In "Rette" stesso stato, nessun pulsante e nessun "Annulla invio".
    await page.goto('/admin/rette');
    const rigaInRette = rigaRette(page, bambino);
    await expect(rigaInRette.getByText('Bonifico ricevuto (importo corretto)', { exact: false })).toBeVisible();
    await expect(rigaInRette.getByRole('button', { name: 'Annulla invio' })).toHaveCount(0);
    await expect(rigaInRette.getByRole('button', { name: 'Annulla verifica' })).toHaveCount(0);
  });

  test('annullare la verifica di un bonifico corretto torna "da verificare", senza altri avvisi', async ({
    page,
    bambino,
    adminDb,
  }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE);
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Bonifico corretto' }).click();
    await expect(riga.getByRole('button', { name: 'Annulla verifica' })).toBeVisible({ timeout: 20_000 });

    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Annulla verifica' }).click();

    await expect(riga.getByText('Bonifico da verificare')).toBeVisible({ timeout: 20_000 });
    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toBeVisible();
    await expect(riga.getByRole('button', { name: 'Importo diverso' })).toBeVisible();
    await expect(riga.getByText('ricontrolla i crediti/debiti', { exact: false })).toHaveCount(0);
  });

  test('annullare la verifica di un bonifico con importo diverso avvisa di ricontrollare i crediti/debiti', async ({
    page,
    bambino,
    adminDb,
  }) => {
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, MESE, { retta_mensile: 170 });
    const { finestra: riga } = await apriGestioneMese(page, bambino, MESE);
    await marcaImportoDiverso(page, riga, bambino, '150', 'Bonifico incompleto E2E annullo');

    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Annulla verifica' }).click();

    await expect(riga.getByText('Bonifico da verificare')).toBeVisible({ timeout: 20_000 });
    const avviso = riga.getByText('ricontrolla i crediti/debiti', { exact: false });
    await expect(avviso).toBeVisible();
    await avviso.getByRole('link', { name: 'vai alla scheda' }).click();
    await page.waitForURL(/\/admin\/bambini\/.+/);
    await expect(page.getByRole('heading', { name: new RegExp(bambino.cognome) })).toBeVisible();
  });

  test('verificare il bonifico anche su un mese passato', async ({ page, bambino, adminDb }) => {
    const mesePassato = '2019-11';
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, mesePassato);
    const { finestra: riga } = await apriGestioneMese(page, bambino, mesePassato);

    await expect(riga.getByRole('button', { name: 'Bonifico corretto' })).toBeEnabled();
    await expect(riga.getByRole('button', { name: 'Importo diverso' })).toBeEnabled();
    page.once('dialog', (dialog) => dialog.accept());
    await riga.getByRole('button', { name: 'Bonifico corretto' }).click();
    await expect(riga.getByText('Bonifico ricevuto (importo corretto)', { exact: false })).toBeVisible({
      timeout: 20_000,
    });
  });

  test('la finestra "Importo diverso" è leggibile su telefono (360 px) + accessibilità', async ({
    page,
    bambino,
    adminDb,
  }) => {
    const mese = '2019-11';
    await inserisciComunicazioneDaVerificare(adminDb!, bambino, mese);
    await page.setViewportSize({ width: 360, height: 740 });
    const { finestra: riga } = await apriGestioneMese(page, bambino, mese);
    await nessunaViolazioneA11yGrave(page);

    await riga.getByRole('button', { name: 'Importo diverso' }).click();
    const popup = finestraImportoDiverso(page, bambino);
    await expect(popup).toBeVisible();

    // Il testo va a capo e il contenuto sta dentro la finestra: nessuno
    // scorrimento orizzontale della finestra.
    await expect(popup).toHaveCSS('white-space', 'normal');
    const scorrimentoOrizzontale = await popup.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(scorrimentoOrizzontale).toBe(false);

    const riquadroFinestra = (await popup.boundingBox())!;
    const campoMese = (await popup.getByLabel('Mese su cui conteggiare la differenza').boundingBox())!;
    expect(campoMese.x + campoMese.width).toBeLessThanOrEqual(riquadroFinestra.x + riquadroFinestra.width);
    await expect(popup.getByText(/^Importo atteso:/)).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  // -------------------------------------------------------------------------
  // Quota di iscrizione (ISC-16..ISC-22; issue #441)
  //
  // Il prezzo `quota_iscrizione` è UNO per tutto l'asilo: il blocco è seriale, parte
  // da 112,00 € a ogni test e rimette i prezzi com'erano alla fine. Va eseguito
  // nel progetto 'chromium-prezzi' (playwright.config.ts, FILE_PREZZI), altrimenti
  // il file 62 cambierebbe il prezzo mentre questi test lo leggono.
  // Le quote hanno anno di riferimento (riga "Da verificare" senza registrazione)
  // oppure un anno fisso e lontano con la riga già scritta nel DB.
  // -------------------------------------------------------------------------
  test.describe('quota di iscrizione', () => {
    test.describe.configure({ mode: 'serial' });

    const ANNO_RIF = annoRiferimentoRoma();
    const ANNO_FISSO = 2020;
    let dbPrezzi: Awaited<ReturnType<typeof accediComeAdminDb>> = null;
    let prezziOriginali: Prezzi | null = null;

    test.beforeAll(async () => {
      dbPrezzi = await accediComeAdminDb();
      if (dbPrezzi) prezziOriginali = await salvaPrezziOriginali(dbPrezzi);
    });

    test.afterAll(async () => {
      if (dbPrezzi && prezziOriginali) await ripristinaPrezzi(dbPrezzi, prezziOriginali);
    });

    test.beforeEach(async () => {
      test.skip(!hasCredenziali('admin') || !dbPrezzi, 'richiede E2E_ADMIN_EMAIL/PASSWORD e le variabili Supabase');
      await scriviPrezzi(dbPrezzi!, { quota_iscrizione: PREZZI_INIZIALI.quota_iscrizione });
    });

    async function confermaCorretto(page: Page, finestra: Locator) {
      page.once('dialog', (dialog) => dialog.accept());
      await finestra.getByRole('button', { name: 'Bonifico corretto' }).click();
    }

    test('ISC-16: segnare la quota come corretta', async ({ page, bambino, adminDb }) => {
      const { riga, finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await expect(finestra.getByText('Bonifico da verificare')).toBeVisible();
      await confermaCorretto(page, finestra);

      await expect(finestra.getByText('Bonifico ricevuto (importo corretto)', { exact: false })).toBeVisible({
        timeout: 20_000,
      });
      await expect(finestra.getByText(/Registrata il/)).toBeVisible();
      await expect(cellaStato(riga).getByText('Pagato', { exact: true })).toBeVisible();

      // Importo atteso e ricevuto salvati, con chi e quando; una sola riga.
      await expect
        .poll(async () => {
          const righe = await leggiQuote(adminDb!, bambino.id);
          return righe.map((r) => [r.anno_inizio, r.stato, Number(r.importo_atteso), Number(r.importo_ricevuto)]);
        })
        .toEqual([[ANNO_RIF, 'corretto', 112, 112]]);
      const [salvata] = await leggiQuote(adminDb!, bambino.id);
      expect(salvata.registrata_il).not.toBeNull();
      expect((salvata.registrata_da_nome ?? '').trim()).not.toBe('');

      // Nessun credito/debito creato.
      await page.goto(`/admin/bambini/${bambino.id}`);
      await expect(page.getByText(/Debito di|Credito di/)).toHaveCount(0);
    });

    test('ISC-17: segnare la quota con importo diverso, senza mese e senza credito/debito', async ({
      page,
      bambino,
      adminDb,
    }) => {
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await marcaQuotaImportoDiverso(page, finestra, bambino, '100', 'Bonifico incompleto, quota E2E');

      await expect(finestra.getByText('Bonifico ricevuto (importo diverso)', { exact: false })).toBeVisible();
      await expect(finestra).toContainText('112,00 €');
      await expect(finestra).toContainText('100,00 €');
      // Avviso: la differenza si gestisce a mano dalla scheda del bambino.
      const avviso = finestra.getByText(/a mano/);
      await expect(avviso).toBeVisible();
      await expect(avviso.getByRole('link', { name: /scheda/ })).toBeVisible();

      await expect
        .poll(async () => {
          const righe = await leggiQuote(adminDb!, bambino.id);
          return righe.map((r) => [r.stato, Number(r.importo_atteso), Number(r.importo_ricevuto), r.nota_bonifico]);
        })
        .toEqual([['importo_diverso', 112, 100, 'Bonifico incompleto, quota E2E']]);

      await page.goto(`/admin/bambini/${bambino.id}`);
      await expect(page.getByText(/Debito di|Credito di/)).toHaveCount(0);
    });

    test('ISC-17: la finestra "Importo diverso" della quota rispetta Esc, focus trattenuto e restituito', async ({
      page,
      bambino,
    }) => {
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      const apri = finestra.getByRole('button', { name: 'Importo diverso' });
      await apri.click();
      const popup = finestraImportoDiverso(page, bambino);
      await expect(popup).toBeVisible();
      await verificaFocusTrattenuto(page, popup);
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
      await expect(finestra).toBeVisible();
      await expect(apri).toBeFocused();
    });

    test('ISC-17: su telefono (360 px) la finestra "Importo diverso" della quota si legge + accessibilità', async ({
      page,
      bambino,
    }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await finestra.getByRole('button', { name: 'Importo diverso' }).click();
      const popup = finestraImportoDiverso(page, bambino);
      await expect(popup).toBeVisible();
      expect(await popup.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);
      await nessunaViolazioneA11yGrave(page);
    });

    test('ISC-18: importo o nota non validi non registrano nulla', async ({ page, bambino, adminDb }) => {
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await finestra.getByRole('button', { name: 'Importo diverso' }).click();
      const popup = finestraImportoDiverso(page, bambino);
      await expect(popup).toBeVisible();

      const importo = popup.getByLabel('Importo ricevuto (€)');
      const nota = popup.getByLabel('Nota bonifico');
      const casi: { importo: string; nota: string; messaggio?: string }[] = [
        { importo: '50', nota: '', messaggio: 'Scrivi una nota che spieghi la differenza.' },
        { importo: '50', nota: '   ', messaggio: 'Scrivi una nota che spieghi la differenza.' },
        { importo: '', nota: 'Nota valida', messaggio: "Inserisci l'importo realmente ricevuto." },
        { importo: '0', nota: 'Nota valida' },
        { importo: '-5', nota: 'Nota valida' },
        { importo: '10000', nota: 'Nota valida' },
        { importo: '12.345', nota: 'Nota valida' },
      ];
      for (const caso of casi) {
        await importo.fill(caso.importo);
        await nota.fill(caso.nota);
        await popup.getByRole('button', { name: 'Conferma' }).click();
        // Un messaggio spiega cosa correggere; la finestra resta aperta con i dati scritti.
        const messaggio = popup.getByRole('alert');
        await expect(messaggio).toBeVisible();
        if (caso.messaggio) await expect(messaggio).toContainText(caso.messaggio);
        await expect(popup).toBeVisible();
        await expect(importo).toHaveValue(caso.importo);
        // Nessuna richiesta ancora in corso prima del caso successivo e del controllo sul DB.
        await expect(popup.getByRole('button', { name: 'Conferma' })).toBeEnabled();
      }
      expect(await leggiQuote(adminDb!, bambino.id)).toHaveLength(0);

      // Un importo uguale all'atteso è ammesso, con la nota obbligatoria.
      await importo.fill('112');
      await nota.fill('Importo uguale ma con nota');
      await popup.getByRole('button', { name: 'Conferma' }).click();
      await expect(finestra.getByRole('button', { name: 'Annulla verifica' })).toBeVisible({ timeout: 20_000 });
      await expect.poll(async () => (await leggiQuote(adminDb!, bambino.id)).map((r) => r.stato)).toEqual(['importo_diverso']);
    });

    test('ISC-19: annullare la verifica di una quota corretta la riporta "Da verificare" con il prezzo attuale', async ({
      page,
      bambino,
      adminDb,
    }) => {
      await inserisciQuota(adminDb!, bambino, ANNO_RIF, { stato: 'corretto', importo_atteso: 112, nota: 'Nota privata che resta' });
      await scriviPrezzi(adminDb!, { quota_iscrizione: 120 });
      const { riga, finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await expect(finestra.getByRole('button', { name: 'Annulla verifica' })).toBeVisible();

      page.once('dialog', (dialog) => dialog.accept());
      await finestra.getByRole('button', { name: 'Annulla verifica' }).click();
      await expect(finestra.getByText('Bonifico da verificare')).toBeVisible({ timeout: 20_000 });
      await expect(finestra.getByText('ricontrolla i crediti/debiti', { exact: false })).toHaveCount(0);
      await expect(finestra.getByRole('button', { name: 'Bonifico corretto' })).toBeVisible();
      await expect(riga.getByRole('cell', { name: '120,00 €', exact: true })).toBeVisible();

      await expect
        .poll(async () => {
          const [r] = await leggiQuote(adminDb!, bambino.id);
          return [r.stato, r.importo_atteso, r.importo_ricevuto, r.nota_bonifico, r.registrata_il, r.registrata_da_nome, r.nota];
        })
        .toEqual(['in_attesa', null, null, null, null, null, 'Nota privata che resta']);
      expect(await leggiQuote(adminDb!, bambino.id)).toHaveLength(1);
    });

    test('ISC-19: annullare una quota con importo diverso avvisa di ricontrollare crediti e debiti', async ({
      page,
      bambino,
      adminDb,
    }) => {
      await inserisciQuota(adminDb!, bambino, ANNO_RIF, {
        stato: 'importo_diverso',
        importo_atteso: 112,
        importo_ricevuto: 100,
        nota_bonifico: 'Differenza di prova',
      });
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      page.once('dialog', (dialog) => dialog.accept());
      await finestra.getByRole('button', { name: 'Annulla verifica' }).click();

      await expect(finestra.getByText('Bonifico da verificare')).toBeVisible({ timeout: 20_000 });
      const avviso = finestra.getByText('ricontrolla i crediti/debiti', { exact: false });
      await expect(avviso).toBeVisible();
      await avviso.getByRole('link', { name: 'vai alla scheda' }).click();
      await page.waitForURL(/\/admin\/bambini\/.+/);
      await expect(page.getByRole('heading', { name: new RegExp(bambino.cognome) })).toBeVisible();
    });

    test('ISC-20: scrivere una nota privata su una quota ancora senza registrazione', async ({
      page,
      bambino,
      adminDb,
    }) => {
      const { riga, finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await expect(finestra.getByRole('heading', { name: 'Nota', level: 3 })).toBeVisible();
      await campoNota(finestra).fill('Pagherà con un bonifico cumulativo');
      await clickEAttendiAzione(page, finestra.getByRole('button', { name: 'Salva', exact: true }));
      await expect(finestra.getByText('Nota salvata')).toBeVisible();
      await expect(cellaStato(riga).getByText('Nota', { exact: true })).toBeVisible();

      // La riga della quota nasce "Da verificare", con la nota.
      await expect
        .poll(async () => (await leggiQuote(adminDb!, bambino.id)).map((r) => [r.stato, r.nota, r.importo_atteso]))
        .toEqual([['in_attesa', 'Pagherà con un bonifico cumulativo', null]]);

      const { finestra: dopo } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await expect(campoNota(dopo)).toHaveValue('Pagherà con un bonifico cumulativo');

      // Svuotando il campo la nota si cancella.
      await campoNota(dopo).fill('');
      await clickEAttendiAzione(page, dopo.getByRole('button', { name: 'Salva', exact: true }));
      await expect.poll(async () => (await leggiQuote(adminDb!, bambino.id))[0].nota).toBeNull();
      await nessunaViolazioneA11yGrave(page);
    });

    test('ISC-20: la nota ha un limite di 500 caratteri e non si mescola con la nota del bonifico', async ({
      page,
      bambino,
      adminDb,
    }) => {
      await inserisciQuota(adminDb!, bambino, ANNO_FISSO, { nota: 'Nota di partenza' });
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_FISSO);
      await expect(campoNota(finestra)).toHaveAttribute('maxlength', '500');
      await campoNota(finestra).fill('x'.repeat(500));
      await campoNota(finestra).pressSequentially('yyy');
      await expect(campoNota(finestra)).toHaveValue('x'.repeat(500));
      await expect(finestra.getByText(/^500\/500/)).toBeVisible();

      // Un testo troppo lungo che arriva comunque al server è respinto: resta la nota già salvata.
      await campoNota(finestra).evaluate((el) => el.removeAttribute('maxlength'));
      await campoNota(finestra).fill('x'.repeat(501));
      await clickEAttendiAzione(page, finestra.getByRole('button', { name: 'Salva', exact: true }));
      await expect(finestra.getByText('al massimo 500 caratteri', { exact: false })).toBeVisible();
      await expect(finestra.getByText('Nota salvata')).toHaveCount(0);
      await expect.poll(async () => (await leggiQuote(adminDb!, bambino.id))[0].nota).toBe('Nota di partenza');

      // Registrare "importo diverso" non tocca la nota privata, e la nota del bonifico è altra cosa.
      await campoNota(finestra).fill('Nota di partenza');
      await marcaQuotaImportoDiverso(page, finestra, bambino, '100', 'Nota del bonifico');
      await expect(campoNota(finestra)).toHaveValue('Nota di partenza');
      await expect
        .poll(async () => {
          const [r] = await leggiQuote(adminDb!, bambino.id);
          return [r.nota, r.nota_bonifico];
        })
        .toEqual(['Nota di partenza', 'Nota del bonifico']);
    });

    test('ISC-20: con quota 0 e nessuna registrazione la riga non c\'è e non si può scrivere la nota', async ({
      page,
      bambino,
      adminDb,
    }) => {
      await scriviPrezzi(adminDb!, { quota_iscrizione: 0 });
      await page.goto(pagamentiBambinoUrl(bambino, ANNO_RIF));
      await expect(rigaMese(page, `${ANNO_RIF}-09`)).toBeVisible();
      await expect(rigaQuota(page, ANNO_RIF)).toHaveCount(0);
      await expect(campoNota(page.locator('body'))).toHaveCount(0);
      expect(await leggiQuote(adminDb!, bambino.id)).toHaveLength(0);
    });

    test('ISC-21: una seconda registrazione sulla stessa quota è rifiutata e non sovrascrive nulla', async ({
      page,
      bambino,
      adminDb,
    }) => {
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);
      await expect(finestra.getByText('Bonifico da verificare')).toBeVisible();

      // Nel frattempo un altro admin registra "importo diverso".
      await inserisciQuota(adminDb!, bambino, ANNO_RIF, {
        stato: 'importo_diverso',
        importo_atteso: 112,
        importo_ricevuto: 100,
        nota_bonifico: 'Registrata da un altro admin',
      });

      await confermaCorretto(page, finestra);
      await expect(
        finestra.getByText('La quota è già stata registrata da un altro utente: ricarica la pagina')
      ).toBeVisible({ timeout: 20_000 });

      // Una sola riga, quella arrivata per prima, intatta.
      const righe = await leggiQuote(adminDb!, bambino.id);
      expect(righe).toHaveLength(1);
      expect([righe[0].stato, Number(righe[0].importo_ricevuto), righe[0].nota_bonifico]).toEqual([
        'importo_diverso',
        100,
        'Registrata da un altro admin',
      ]);
    });

    test('ISC-21: un secondo "Annulla verifica" non fa nulla e dice che la quota è già "Da verificare"', async ({
      page,
      bambino,
      adminDb,
    }) => {
      await inserisciQuota(adminDb!, bambino, ANNO_RIF, { stato: 'corretto', importo_atteso: 112 });
      const { finestra } = await apriGestioneQuota(page, bambino, ANNO_RIF);

      // Nel frattempo un altro admin ha già annullato la verifica.
      const { error } = await adminDb!
        .from('quote_iscrizione')
        .update({ stato: 'in_attesa', importo_atteso: null, importo_ricevuto: null, nota_bonifico: null, registrata_il: null, registrata_da_nome: null })
        .eq('bambino_id', bambino.id);
      expect(error).toBeNull();

      page.once('dialog', (dialog) => dialog.accept());
      await finestra.getByRole('button', { name: 'Annulla verifica' }).click();
      await expect(finestra.getByText(/già.*Da verificare/)).toBeVisible({ timeout: 20_000 });
      const righe = await leggiQuote(adminDb!, bambino.id);
      expect(righe).toHaveLength(1);
      expect(righe[0].stato).toBe('in_attesa');
    });

    test('ISC-21: il database non ammette due righe per lo stesso bambino e anno', async ({ bambino, adminDb }) => {
      await inserisciQuota(adminDb!, bambino, ANNO_FISSO);
      const { error } = await adminDb!
        .from('quote_iscrizione')
        .insert({ bambino_id: bambino.id, anno_inizio: ANNO_FISSO, stato: 'in_attesa' });
      expect(error?.code).toBe('23505');
      expect(await leggiQuote(adminDb!, bambino.id)).toHaveLength(1);
    });

    // ISC-22: dall'API del database (chiave anon e sessione del ruolo), come fa l'app.
    // Le azioni dal server sono coperte dal test pgTAP (supabase/tests/database/quote_iscrizione.test.sql).
    for (const ruolo of ['maestra', 'assistente', 'genitore', 'anonimo'] as const) {
      test(`ISC-22: ${ruolo} non legge né scrive le quote di iscrizione`, async ({ bambino, adminDb }) => {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const chiave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        test.skip(!url || !chiave, 'richiede NEXT_PUBLIC_SUPABASE_URL/ANON_KEY');
        const cred = ruolo === 'anonimo' ? null : credenziali(ruolo);
        test.skip(ruolo !== 'anonimo' && !cred, `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);

        const id = await inserisciQuota(adminDb!, bambino, ANNO_FISSO, { stato: 'corretto', importo_atteso: 112, nota: 'Nota riservata' });
        const db = createClient(url!, chiave!, { auth: { persistSession: false, autoRefreshToken: false } });
        if (cred) {
          const { error } = await db.auth.signInWithPassword(cred);
          expect(error).toBeNull();
        }

        // Lettura: nessun dato (righe vuote o errore di privilegio).
        const lettura = await db.from('quote_iscrizione').select('*').eq('bambino_id', bambino.id);
        expect(lettura.data ?? []).toEqual([]);
        // Scrittura: nessuna riga inserita, modificata o cancellata.
        const inserimento = await db
          .from('quote_iscrizione')
          .insert({ bambino_id: bambino.id, anno_inizio: ANNO_FISSO + 1, stato: 'in_attesa' });
        expect(inserimento.error).not.toBeNull();
        const modifica = await db.from('quote_iscrizione').update({ stato: 'in_attesa' }).eq('id', id).select('id');
        expect(modifica.data ?? []).toEqual([]);
        const cancellazione = await db.from('quote_iscrizione').delete().eq('id', id).select('id');
        expect(cancellazione.data ?? []).toEqual([]);

        const righe = await leggiQuote(adminDb!, bambino.id);
        expect(righe).toHaveLength(1);
        expect([righe[0].stato, righe[0].nota]).toEqual(['corretto', 'Nota riservata']);
      });
    }

    test('ISC-22: nemmeno l\'admin può cancellare una quota', async ({ bambino, adminDb }) => {
      const id = await inserisciQuota(adminDb!, bambino, ANNO_FISSO);
      const cancellazione = await adminDb!.from('quote_iscrizione').delete().eq('id', id).select('id');
      expect(cancellazione.data ?? []).toEqual([]);
      expect(await leggiQuote(adminDb!, bambino.id)).toHaveLength(1);
    });
  });
});
