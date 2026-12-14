// Requisito: specs/61 - email-pasti-rojac.md
//
// Il mese 2020-01 (gennaio 2020: 23 giorni feriali, nessuna chiusura né
// pasto comunicato nel DB di test) rende i numeri prevedibili: 0 pasti
// bambini, 23 giorni di scuola, 2 × 23 = 46 pasti insegnanti, totale 46.
//
// In CI ROJAC_EMAIL_DESTINATARIO è un indirizzo fittizio @example.com
// (.github/workflows/ci.yml) e RESEND_API_KEY non c'è, ma EMAIL_DRY_RUN sì:
// l'invio è simulato e riesce. I test dell'invio riuscito girano con
// RESEND_API_KEY o EMAIL_DRY_RUN (`emailDisponibile()`), come
// 56-comunicazione-retta-mensile.spec.ts; quelli dell'"errore nell'invio"
// solo senza nessuno dei due (in CI si saltano). Si usano solo indirizzi
// @example.com per Rojac (mai un indirizzo reale).
import { test, expect } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { accediComeAdminDb } from './fixture-bambino';
import {
  PAGINA_MODELLI_ROJAC,
  SEGNAPOSTI_ATTESI,
  conModelloModificato,
  leggiModello,
  salvaModello,
  sezioneModello,
  type ModelloRojac,
} from './pagina-modelli-rojac';
import {
  chiudiPopupErrore,
  credenziali,
  emailDisponibile,
  hasCredenziali,
  meseSuccessivoRoma,
  nessunaViolazioneA11yGrave,
  popupErrore,
  statoAutenticazione,
  verificaFocusTrattenuto,
  type Ruolo,
} from './helpers';

const MESE_NOTO = '/dashboard/report?tipo=mensile&periodo=2020-01';
// Mesi per il registro degli invii: 2019-03 riceve righe inserite dal test
// (due invii, vince il più recente); 2019-02 non ne riceve mai. 2020-01
// riceve una riga solo se un test invia la mail (RESEND_API_KEY o EMAIL_DRY_RUN).
const MESE_CON_INVII = '/dashboard/report?tipo=mensile&periodo=2019-03';
const MESE_SENZA_INVII = '/dashboard/report?tipo=mensile&periodo=2019-02';
const ROJAC = process.env.ROJAC_EMAIL_DESTINATARIO;
const ASILO = process.env.REPORT_EMAIL_DESTINATARIO || 'info@asilosartorio.it';

// Client con la chiave anon e il login del ruolo (mai service_role): le
// letture e le scritture passano dalla RLS come nell'app.
async function accediComeDb(ruolo: Ruolo): Promise<SupabaseClient | null> {
  const cred = credenziali(ruolo);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chiaveAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!cred || !url || !chiaveAnon) return null;
  const db = createClient(url, chiaveAnon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.auth.signInWithPassword(cred);
  if (error) throw new Error(`Login ${ruolo} non riuscito: ${error.message}`);
  return db;
}

async function confermaInvio(page: import('@playwright/test').Page) {
  await page.goto(MESE_NOTO);
  await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
  await page
    .getByRole('dialog', { name: 'Anteprima mail a Rojac' })
    .getByRole('button', { name: 'Conferma invio' })
    .click();
}

function riquadro(page: import('@playwright/test').Page) {
  return page.getByRole('region', { name: 'Mail mensile a Rojac' });
}

test.describe('61 — Mail mensile dei pasti a Rojac', () => {
  test.describe('come admin', () => {
    // Il test sul modello cambia la riga unica `impostazioni_email_rojac`
    // da cui dipendono le anteprime: esecuzione seriale, e quel test sta
    // in fondo e ripristina il testo.
    test.describe.configure({ mode: 'serial' });
    test.use({ storageState: statoAutenticazione('admin') });

    test.beforeEach(async () => {
      test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
    });

    test('il report mensile mostra pasti bambini, pasti insegnanti (2 per giorno di scuola) e totale', async ({
      page,
    }) => {
      await page.goto(MESE_NOTO);
      const box = riquadro(page);
      await expect(box).toBeVisible();
      await expect(box.getByText('Pasti bambini:')).toBeVisible();
      await expect(box.locator('div', { hasText: /^Pasti bambini:\s*0$/ })).toBeVisible();
      await expect(box.getByText('23 giorni di scuola × 2')).toBeVisible();
      await expect(box.locator('div', { hasText: /^Totale pasti:\s*46$/ })).toBeVisible();
      await expect(box.getByRole('link', { name: 'Modelli email Rojac' })).toBeVisible();
      await nessunaViolazioneA11yGrave(page);
    });

    test('il mese corrente mostra il riquadro (giorni di scuola solo fino a oggi)', async ({ page }) => {
      await page.goto('/dashboard/report?tipo=mensile');
      await expect(riquadro(page)).toBeVisible();
    });

    test('nelle viste settimanale e giornaliera il riquadro non c\'è', async ({ page }) => {
      await page.goto('/dashboard/report?tipo=settimanale');
      await expect(page.getByRole('heading', { name: 'Report' })).toBeVisible();
      await expect(riquadro(page)).toHaveCount(0);
      await page.goto('/dashboard/report?tipo=giornaliero');
      await expect(page.getByRole('heading', { name: 'Report' })).toBeVisible();
      await expect(riquadro(page)).toHaveCount(0);
    });

    test('su un mese futuro il riquadro non c\'è', async ({ page }) => {
      await page.goto(`/dashboard/report?tipo=mensile&periodo=${meseSuccessivoRoma()}`);
      await expect(page.getByRole('heading', { name: 'Report' })).toBeVisible();
      await expect(riquadro(page)).toHaveCount(0);
    });

    test('indirizzo di Rojac non configurato: avviso al posto dell\'invio', async ({ page }) => {
      test.skip(!!ROJAC, 'ROJAC_EMAIL_DESTINATARIO è configurato in questo ambiente');
      await page.goto(MESE_NOTO);
      const box = riquadro(page);
      await expect(box.getByText(/indirizzo email di Rojac non è configurato/)).toBeVisible();
      await expect(box.getByRole('button', { name: 'Invia a Rojac' })).toHaveCount(0);
    });

    test('Invia a Rojac apre un\'anteprima con destinatario, copia, oggetto e corpo', async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();

      const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });
      await expect(popup).toBeVisible();
      await expect(popup).toContainText(ROJAC!);
      await expect(popup).toContainText(ASILO);
      await expect(popup).toContainText('gennaio 2020');
      await expect(popup).toContainText('Pasti bambini: 0');
      await expect(popup).toContainText('23 giorni di scuola): 46');
      await expect(popup).toContainText('Totale pasti: 46');
      await expect(popup.getByRole('button', { name: 'Conferma invio' })).toBeVisible();
      await nessunaViolazioneA11yGrave(page);
    });

    test('annullare l\'anteprima non invia nulla', async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });
      await popup.getByRole('button', { name: 'Annulla' }).click();
      await expect(popup).toHaveCount(0);
      await expect(page.getByText('Riepilogo inviato a Rojac')).toHaveCount(0);
    });

    test("Esc chiude l'anteprima senza inviare nulla", async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });
      await expect(popup).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
      await expect(page.getByText('Riepilogo inviato a Rojac')).toHaveCount(0);
    });

    test("l'anteprima trattiene il focus", async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });
      await expect(popup).toBeVisible();
      await verificaFocusTrattenuto(page, popup);
    });

    test('chiudendo l\'anteprima il focus torna a "Invia a Rojac"', async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      await page.goto(MESE_NOTO);
      const apri = riquadro(page).getByRole('button', { name: 'Invia a Rojac' });
      const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });

      await apri.click();
      await popup.getByRole('button', { name: 'Annulla' }).click();
      await expect(popup).toHaveCount(0);
      await expect(apri).toBeFocused();

      await apri.click();
      await expect(popup).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
      await expect(apri).toBeFocused();
    });

    test('un errore del servizio email mostra un messaggio chiaro e non conta come inviato', async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      test.skip(emailDisponibile(), 'con RESEND_API_KEY o EMAIL_DRY_RUN l\'invio riesce davvero');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      await page
        .getByRole('dialog', { name: 'Anteprima mail a Rojac' })
        .getByRole('button', { name: 'Conferma invio' })
        .click();

      const errore = popupErrore(page, 'Mail non inviata');
      await expect(errore).toBeVisible({ timeout: 20_000 });
      await chiudiPopupErrore(errore);
      await expect(page.getByText('Riepilogo inviato a Rojac')).toHaveCount(0);
    });

    test('confermare l\'invio manda la mail e mostra la conferma', async ({ page }) => {
      test.skip(!ROJAC || !emailDisponibile(), 'richiede ROJAC_EMAIL_DESTINATARIO e RESEND_API_KEY (o EMAIL_DRY_RUN)');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      await page
        .getByRole('dialog', { name: 'Anteprima mail a Rojac' })
        .getByRole('button', { name: 'Conferma invio' })
        .click();
      await expect(page.getByText('Riepilogo inviato a Rojac')).toBeVisible({ timeout: 20_000 });
    });

    test('un invio riuscito viene registrato e compare come ultimo invio', async ({ page }) => {
      test.skip(!ROJAC || !emailDisponibile(), 'richiede ROJAC_EMAIL_DESTINATARIO e RESEND_API_KEY (o EMAIL_DRY_RUN)');
      await confermaInvio(page);
      await expect(page.getByText('Riepilogo inviato a Rojac')).toBeVisible({ timeout: 20_000 });
      const db = await accediComeAdminDb();
      const { data } = await db!.from('invii_rojac').select('mese, inviato_il, inviato_da').eq('mese', '2020-01');
      expect(data!.length).toBeGreaterThan(0);
      expect(data![0].inviato_da).toBeTruthy();
      await expect(riquadro(page).getByText(/Ultimo invio: \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)).toBeVisible();
    });

    test('un invio fallito non registra nulla', async ({ page }) => {
      test.skip(!ROJAC, 'richiede ROJAC_EMAIL_DESTINATARIO');
      test.skip(emailDisponibile(), "con RESEND_API_KEY o EMAIL_DRY_RUN l'invio riesce davvero");
      await confermaInvio(page);
      const errore = popupErrore(page, 'Mail non inviata');
      await expect(errore).toBeVisible({ timeout: 20_000 });
      await chiudiPopupErrore(errore);
      const db = await accediComeAdminDb();
      const { data } = await db!.from('invii_rojac').select('id').eq('mese', '2020-01');
      expect(data).toEqual([]);
      await page.goto(MESE_NOTO);
      await expect(riquadro(page).getByText(/Ultimo invio:/)).toHaveCount(0);
    });

    // Non riproducibile da e2e: non si può far fallire la scrittura sul
    // database di test con la sessione dell'admin. La scelta dell'esito
    // (ok con avviso, mail non rimandata) è coperta dai test unit di
    // esitoDopoInvioRojac in lib/emailRojac.test.ts.
    test('la mail parte ma il registro non si aggiorna: ok con avviso (coperto da unit)', async () => {
      test.skip(true, 'coperto da lib/emailRojac.test.ts (esitoDopoInvioRojac)');
    });

    test("il riquadro mostra l'ultimo invio del mese (il più recente)", async ({ page }) => {
      const db = await accediComeAdminDb();
      test.skip(!db, 'richiede E2E_ADMIN_EMAIL/PASSWORD e le variabili Supabase');
      const { data: utente } = await db!.auth.getUser();
      const inviatoDa = utente.user!.id;
      // 08:30 UTC di aprile = 10:30 a Roma (ora legale). Il registro è in
      // sola aggiunta: le righe restano fino al reset del DB di test.
      const { error } = await db!.from('invii_rojac').insert([
        { mese: '2019-03', inviato_il: '2019-04-02T07:00:00Z', inviato_da: inviatoDa },
        { mese: '2019-03', inviato_il: '2019-04-15T08:30:00Z', inviato_da: inviatoDa },
      ]);
      expect(error).toBeNull();

      await page.goto(MESE_CON_INVII);
      await expect(riquadro(page).getByText('Ultimo invio: 15/04/2019 10:30')).toBeVisible();
      await nessunaViolazioneA11yGrave(page);
    });

    test('un mese senza invii non mostra nessuna riga "Ultimo invio"', async ({ page }) => {
      await page.goto(MESE_SENZA_INVII);
      await expect(riquadro(page)).toBeVisible();
      await expect(riquadro(page).getByText(/Ultimo invio:/)).toHaveCount(0);
    });

    // Il Reply-To non è osservabile dall'interfaccia: il payload è verificato
    // dal test unit lib/email.test.ts. Qui si controlla solo che l'invio con
    // reply_to vada a buon fine (Resend rifiuta un payload non valido).
    test("una risposta di Rojac arriva all'asilo, non al mittente tecnico (Reply-To)", async ({ page }) => {
      test.skip(!ROJAC || !emailDisponibile(), 'richiede ROJAC_EMAIL_DESTINATARIO e RESEND_API_KEY (o EMAIL_DRY_RUN)');
      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
      await page
        .getByRole('dialog', { name: 'Anteprima mail a Rojac' })
        .getByRole('button', { name: 'Conferma invio' })
        .click();
      await expect(page.getByText('Riepilogo inviato a Rojac')).toBeVisible({ timeout: 20_000 });
    });

    test('la pagina mostra tre modelli, ciascuno con i propri segnaposto e "Salva modello"', async ({ page }) => {
      await page.goto(PAGINA_MODELLI_ROJAC);
      await expect(page.getByRole('heading', { name: 'Modelli email Rojac', level: 1 })).toBeVisible();
      for (const modello of ['mensile', 'giornaliero', 'notifica'] as ModelloRojac[]) {
        const sezione = sezioneModello(page, modello);
        await expect(sezione).toBeVisible();
        await expect(sezione.getByLabel('Oggetto')).toBeVisible();
        await expect(sezione.getByLabel('Corpo')).toBeVisible();
        await expect(sezione.getByRole('button', { name: 'Salva modello' })).toBeVisible();
        // Il segnaposto compare anche dentro la textarea: si guarda solo
        // l'elenco dei segnaposto disponibili (il paragrafo mono).
        const elenco = sezione.locator('p.font-mono');
        for (const segnaposto of SEGNAPOSTI_ATTESI[modello]) {
          await expect(elenco).toContainText(segnaposto);
        }
      }
      await nessunaViolazioneA11yGrave(page);
    });

    test('la pagina si raggiunge da Impostazioni e dal riquadro del report', async ({ page }) => {
      await page.goto('/admin/impostazioni-avanzate');
      await page.getByRole('main').getByRole('link', { name: /Modelli email Rojac/ }).click();
      await page.waitForURL(PAGINA_MODELLI_ROJAC);
      await expect(page.getByRole('heading', { name: 'Modelli email Rojac', level: 1 })).toBeVisible();

      await page.goto(MESE_NOTO);
      await riquadro(page).getByRole('link', { name: 'Modelli email Rojac' }).click();
      await page.waitForURL(PAGINA_MODELLI_ROJAC);
    });

    test('i modelli nuovi hanno un testo di default', async ({ page }) => {
      await page.goto(PAGINA_MODELLI_ROJAC);
      const giornaliero = await leggiModello(page, 'giornaliero');
      expect(giornaliero.oggetto).not.toBe('');
      expect(giornaliero.corpo).toContain('{{elenco_bambini}}');
      const notifica = await leggiModello(page, 'notifica');
      expect(notifica.oggetto).not.toBe('');
      expect(notifica.corpo).toContain('{{esito_mail_rojac}}');
    });

    test('salvare un modello con oggetto o corpo vuoto mostra un errore e non cambia nulla', async ({ page }) => {
      await page.goto(PAGINA_MODELLI_ROJAC);
      const prima = await leggiModello(page, 'notifica');
      // Solo spazi: passa il controllo del browser, lo ferma il server.
      await salvaModello(page, 'notifica', { oggetto: '   ', corpo: prima.corpo });
      await expect(page.getByText("Compila sia l'oggetto che il corpo del modello.")).toBeVisible({
        timeout: 20_000,
      });
      await page.goto(PAGINA_MODELLI_ROJAC);
      expect(await leggiModello(page, 'notifica')).toEqual(prima);
    });

    // Gli ultimi tre test modificano le righe uniche dei modelli e le
    // ripristinano (conModelloModificato).
    test("modificare il modello della mail giornaliera: viene salvato, gli altri restano invariati", async ({
      page,
    }) => {
      await page.goto(PAGINA_MODELLI_ROJAC);
      const mensile = await leggiModello(page, 'mensile');
      const notifica = await leggiModello(page, 'notifica');
      const marcatore = `E2E giornaliero ${Date.now()}`;
      await conModelloModificato(
        page,
        'giornaliero',
        { oggetto: `${marcatore} {{data}}`, corpo: 'Totale E2E: {{totale_pasti}}' },
        async () => {
          await page.reload();
          expect(await leggiModello(page, 'giornaliero')).toEqual({
            oggetto: `${marcatore} {{data}}`,
            corpo: 'Totale E2E: {{totale_pasti}}',
          });
          expect(await leggiModello(page, 'mensile')).toEqual(mensile);
          expect(await leggiModello(page, 'notifica')).toEqual(notifica);
        }
      );
    });

    test("modificare il modello della notifica all'asilo: viene salvato, gli altri restano invariati", async ({
      page,
    }) => {
      await page.goto(PAGINA_MODELLI_ROJAC);
      const mensile = await leggiModello(page, 'mensile');
      const giornaliero = await leggiModello(page, 'giornaliero');
      const marcatore = `E2E notifica ${Date.now()}`;
      await conModelloModificato(
        page,
        'notifica',
        { oggetto: `${marcatore} {{data}}`, corpo: '{{numero_pasti}} pasti: {{esito_mail_rojac}}' },
        async () => {
          await page.reload();
          expect(await leggiModello(page, 'notifica')).toEqual({
            oggetto: `${marcatore} {{data}}`,
            corpo: '{{numero_pasti}} pasti: {{esito_mail_rojac}}',
          });
          expect(await leggiModello(page, 'mensile')).toEqual(mensile);
          expect(await leggiModello(page, 'giornaliero')).toEqual(giornaliero);
        }
      );
    });

    // Ultimo: modifica la riga unica del modello mensile e la ripristina.
    test('modificare il modello mensile: viene salvato, mostra l\'ultimo salvataggio ed è usato dall\'anteprima', async ({
      page,
    }) => {
      const marcatore = `E2E Rojac ${Date.now()}`;
      await conModelloModificato(
        page,
        'mensile',
        { oggetto: `${marcatore} {{mese}}`, corpo: 'Totale E2E: {{totale_pasti}}' },
        async () => {
          if (!ROJAC) return;
          await page.goto(MESE_NOTO);
          await riquadro(page).getByRole('button', { name: 'Invia a Rojac' }).click();
          const popup = page.getByRole('dialog', { name: 'Anteprima mail a Rojac' });
          await expect(popup).toContainText(`${marcatore} gennaio 2020`);
          await expect(popup).toContainText('Totale E2E: 46');
        }
      );
    });
  });

  for (const ruolo of ['maestra', 'assistente'] as const) {
    test.describe(`come ${ruolo}`, () => {
      test.use({ storageState: statoAutenticazione(ruolo) });

      test.beforeEach(async () => {
        test.skip(!hasCredenziali(ruolo), `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);
      });

      test(`${ruolo}: il report mensile non mostra il riquadro per Rojac`, async ({ page }) => {
        await page.goto(MESE_NOTO);
        await expect(page.getByRole('heading', { name: 'Report' })).toBeVisible();
        await expect(riquadro(page)).toHaveCount(0);
      });

      test(`${ruolo}: /admin/rojac/template reindirizza alla dashboard`, async ({ page }) => {
        await page.goto('/admin/rojac/template');
        await page.waitForURL('/dashboard');
      });
    });
  }

  test.describe('come genitore', () => {
    test.use({ storageState: statoAutenticazione('genitore') });

    test.beforeEach(async () => {
      test.skip(!hasCredenziali('genitore'), 'richiede E2E_GENITORE_EMAIL/PASSWORD');
    });

    test('genitore: /admin/rojac/template reindirizza alla dashboard', async ({ page }) => {
      await page.goto('/admin/rojac/template');
      await page.waitForURL('/dashboard');
    });
  });

  // Scenario "il registro è solo dell'admin": il database stesso rifiuta
  // lettura e scrittura agli altri ruoli (RLS). Le regole complete sono
  // nei test pgTAP supabase/tests/database/invii_rojac.test.sql.
  for (const ruolo of ['maestra', 'assistente', 'genitore'] as const) {
    test(`${ruolo}: il registro degli invii a Rojac non si legge né si scrive`, async () => {
      test.skip(!hasCredenziali(ruolo), `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);
      const db = await accediComeDb(ruolo);
      test.skip(!db, 'richiedono le variabili Supabase');
      const lettura = await db!.from('invii_rojac').select('id');
      expect(lettura.data ?? []).toEqual([]);
      const { data: utente } = await db!.auth.getUser();
      const scrittura = await db!.from('invii_rojac').insert({ mese: '2019-03', inviato_da: utente.user!.id });
      expect(scrittura.error).not.toBeNull();
    });
  }

  // Scenario "i modelli sono leggibili e scrivibili solo dall'admin": il
  // database stesso rifiuta lettura e scrittura agli altri ruoli (RLS). Le
  // regole complete sono nel test pgTAP
  // supabase/tests/database/impostazioni_email_rojac_giornaliera_notifica.test.sql.
  for (const ruolo of ['maestra', 'assistente', 'genitore'] as const) {
    test(`${ruolo}: i modelli giornaliero e notifica non si leggono né si scrivono`, async () => {
      test.skip(!hasCredenziali(ruolo), `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);
      const db = await accediComeDb(ruolo);
      test.skip(!db, 'richiedono le variabili Supabase');
      for (const tabella of ['impostazioni_email_rojac_giornaliera', 'impostazioni_email_rojac_notifica']) {
        const lettura = await db!.from(tabella).select('oggetto');
        expect(lettura.data ?? []).toEqual([]);
        const scrittura = await db!.from(tabella).update({ oggetto: 'manomesso' }).eq('id', true).select('id');
        expect(scrittura.data ?? []).toEqual([]);
      }
    });
  }

  // Scenario "la maestra legge solo il modello giornaliero tramite funzione".
  test('maestra: legge solo oggetto e corpo del modello giornaliero tramite la funzione', async () => {
    test.skip(!hasCredenziali('maestra'), 'richiede E2E_MAESTRA_EMAIL/PASSWORD');
    const db = await accediComeDb('maestra');
    test.skip(!db, 'richiedono le variabili Supabase');
    const { data, error } = await db!.rpc('modello_email_rojac_giornaliero');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(Object.keys(data![0]).sort()).toEqual(['corpo', 'oggetto']);
  });

  for (const ruolo of ['assistente', 'genitore'] as const) {
    test(`${ruolo}: la funzione del modello giornaliero la respinge con un errore`, async () => {
      test.skip(!hasCredenziali(ruolo), `richiede E2E_${ruolo.toUpperCase()}_EMAIL/PASSWORD`);
      const db = await accediComeDb(ruolo);
      test.skip(!db, 'richiedono le variabili Supabase');
      const { data, error } = await db!.rpc('modello_email_rojac_giornaliero');
      expect(error?.code).toBe('42501');
      expect(data).toBeNull();
    });
  }
});
