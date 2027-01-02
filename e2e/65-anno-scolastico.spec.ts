// Requisito: specs/65 - anno-scolastico.md — ANN-01..ANN-05 (issue #464).
// Gli scenari ANN-06..ANN-32 appartengono alle issue successive (vedi "Ordine
// di realizzazione" nella spec): avranno qui il loro test con quelle issue.
//
// ATTENZIONE. Può esistere UN SOLO anno in preparazione in tutto il database:
// solo questo file ne crea, i test girano in ordine in un solo worker (mode
// 'default': un fallimento non salta i successivi) e ogni test ripulisce prima
// e dopo, anche se fallisce. Aiuti e limiti in ./pagina-anno-scolastico.
import { test, expect } from './fixture-bambino';
import { SEZIONE_FIXTURE_ID, accediComeAdminDb } from './fixture-bambino';
import type { Locator, Page } from '@playwright/test';
import {
  alertApp,
  clickEAttendiAzione,
  formCreaBambino,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  rigaSezione,
  statoAutenticazione,
} from './helpers';
import {
  ERRORE_ANNO_ESISTENTE,
  ERRORE_DATE,
  ERRORE_NON_SEGUE,
  ERRORE_SECONDA_PREPARAZIONE,
  PREFISSO_SEZIONE,
  annoAttivo,
  annoCheSegue,
  annoScelto,
  campiAnno,
  creaAnnoConcluso,
  creaAnnoInPreparazione,
  creaSezioneDaForm,
  creaSezioneDiAnno,
  dbLocaleDisponibile,
  eliminaAnnoConcluso,
  formCreaAnno,
  inviaNuovoAnno,
  leggiAnni,
  linkAnno,
  navigazioneAnni,
  nomeSezioneUnico,
  pulisciAnnoInPreparazione,
  sezioniPerNome,
} from './pagina-anno-scolastico';
import { PERCORSO_UTENTI } from './pagina-personale';
import { formCreaSezione } from './pagina-prezzi';

// La sezione del seed (supabase/seed.sql).
const SEZIONE_SEED = 'Girasoli';

const ERRORE_SEZIONE_NON_ATTIVA = "Scegli una sezione dell'anno scolastico attivo.";

// La tendina non offre la classe; la aggiungo a mano, come farebbe una
// richiesta costruita fuori dalla schermata.
async function forzaSezione(tendina: Locator, nome: string, sezioneId: string): Promise<void> {
  await expect(tendina.locator('option', { hasText: nome })).toHaveCount(0);
  await tendina.evaluate((select: HTMLSelectElement, id) => {
    select.add(new Option('Forzata', id));
    select.value = id;
  }, sezioneId);
}

const classiEBambini = (page: Page) => page.locator('#classi-e-bambini-assegnati');

test.describe('65 — Anno scolastico', () => {
  test.describe.configure({ mode: 'default' });
  test.use({ storageState: statoAutenticazione('admin') });

  test.beforeEach(async ({ adminDb }) => {
    test.skip(!hasCredenziali('admin') || !adminDb, 'richiede E2E_ADMIN_EMAIL/PASSWORD e le variabili Supabase');
    const libero = await pulisciAnnoInPreparazione(adminDb!);
    test.skip(!libero, "c'è già un anno in preparazione con classi non create dai test: non lo tocco");
  });

  // Gira anche quando il test fallisce.
  test.afterEach(async () => {
    const db = await accediComeAdminDb();
    if (db) await pulisciAnnoInPreparazione(db);
  });

  test("ANN-01: dopo l'aggiornamento tutto è nell'anno 2026/2027 e nulla cambia", async ({
    page,
    adminDb,
  }) => {
    const db = adminDb!;
    const attivo = await annoAttivo(db);
    expect(attivo).toMatchObject({
      nome: '2026/2027',
      data_inizio: '2026-09-01',
      data_fine: '2027-06-30',
    });

    // Tutte le sezioni esistenti appartengono all'anno attivo.
    const { data: sezioni, error } = await db.from('sezioni').select('id, anno_scolastico_id');
    expect(error?.message ?? null).toBeNull();
    expect(sezioni!.length).toBeGreaterThan(0);
    expect(sezioni!.filter((s) => s.anno_scolastico_id !== attivo.id)).toEqual([]);

    // Un bambino del seed resta nella sua sezione, che è dell'anno attivo.
    const { data: bambino } = await db
      .from('bambini')
      .select('attiva, sezione_id, sezioni(anno_scolastico_id)')
      .eq('id', '00000000-0000-0000-0000-000000000011')
      .single();
    expect(bambino).toMatchObject({
      attiva: true,
      sezione_id: SEZIONE_FIXTURE_ID,
      sezioni: { anno_scolastico_id: attivo.id },
    });

    // E la pagina mostra quello che mostrava.
    await page.goto('/admin');
    await expect(annoScelto(page)).toContainText('2026/2027');
    await expect(annoScelto(page)).toContainText('Attivo');
    await expect(rigaSezione(page, SEZIONE_SEED).first()).toBeVisible();
    await expect(classiEBambini(page).getByRole('link', { name: 'Anna Rossi' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  test("ANN-02: l'admin crea l'anno in preparazione", async ({ page, adminDb }) => {
    const db = adminDb!;
    const proposto = annoCheSegue(await annoAttivo(db));

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Anni scolastici' })).toBeVisible();
    const campi = campiAnno(page);
    await expect(campi.nome).toHaveValue(proposto.nome);
    await expect(campi.inizio).toHaveValue(proposto.data_inizio);
    await expect(campi.fine).toHaveValue(proposto.data_fine);
    await nessunaViolazioneA11yGrave(page);

    // Le date si possono cambiare prima di confermare.
    const anno = Number(proposto.nome.slice(0, 4));
    const scelto = { nome: proposto.nome, data_inizio: `${anno}-09-06`, data_fine: `${anno + 1}-06-23` };
    await inviaNuovoAnno(page, scelto);
    await expect(alertApp(page)).toHaveCount(0);

    await expect(linkAnno(page, scelto.nome)).toBeVisible();
    await expect(formCreaAnno(page)).toHaveCount(0);
    await linkAnno(page, scelto.nome).click();
    await expect(annoScelto(page)).toContainText(scelto.nome);
    await expect(annoScelto(page)).toContainText('In preparazione');

    // Senza classi e senza bambini.
    await expect(page.getByText('Nessuna sezione ancora creata.').first()).toBeVisible();
    await expect(page.getByRole('main').locator('a[href^="/admin/bambini/"]')).toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);

    const creato = (await leggiAnni(db)).find((a) => a.nome === scelto.nome);
    expect(creato).toMatchObject({ ...scelto, stato: 'in_preparazione' });
    const { data: sezioni } = await db.from('sezioni').select('id').eq('anno_scolastico_id', creato!.id);
    expect(sezioni).toEqual([]);
  });

  test('ANN-03: non si creano anni doppi o con date sbagliate', async ({ page, adminDb }) => {
    const db = adminDb!;
    const attivo = await annoAttivo(db);
    const proposto = annoCheSegue(attivo);
    const prima = await leggiAnni(db);

    const casi = [
      { caso: 'anno già esistente', invio: { ...proposto, nome: attivo.nome }, errore: ERRORE_ANNO_ESISTENTE },
      { caso: 'anno che non segue quello attivo', invio: annoCheSegue(attivo, 2), errore: ERRORE_NON_SEGUE },
      {
        caso: 'fine prima dell\'inizio',
        invio: { ...proposto, data_inizio: proposto.data_fine, data_fine: proposto.data_inizio },
        errore: ERRORE_DATE,
      },
    ];
    for (const { caso, invio, errore } of casi) {
      await test.step(caso, async () => {
        await page.goto('/admin');
        await inviaNuovoAnno(page, invio);
        await expect(alertApp(page)).toContainText(errore);
        expect(await leggiAnni(db)).toEqual(prima);
      });
    }

    await test.step('secondo anno in preparazione', async () => {
      // La pagina è aperta con il form; intanto l'anno viene creato altrove.
      await page.goto('/admin');
      await expect(formCreaAnno(page)).toBeVisible();
      await creaAnnoInPreparazione(db);
      const conPreparazione = await leggiAnni(db);

      await inviaNuovoAnno(page, annoCheSegue(attivo, 2));
      await expect(alertApp(page)).toContainText(ERRORE_SECONDA_PREPARAZIONE);
      expect(await leggiAnni(db)).toEqual(conPreparazione);

      // Ricaricando, il form per crearne un altro non c'è più.
      await page.goto('/admin');
      await expect(annoScelto(page)).toContainText('Attivo');
      await expect(formCreaAnno(page)).toHaveCount(0);
    });
  });

  test('ANN-04: scegliere l\'anno su cui lavorare in "Sezioni e bambini"', async ({
    page,
    adminDb,
    bambino,
  }) => {
    const db = adminDb!;
    const attivo = await annoAttivo(db);
    const preparazione = await creaAnnoInPreparazione(db);
    const sezioneNuova = nomeSezioneUnico('preparazione');
    await creaSezioneDiAnno(db, preparazione.id, sezioneNuova);

    // All'apertura: l'anno attivo, con nome e stato, e solo i suoi dati.
    await page.goto('/admin');
    await expect(annoScelto(page)).toContainText(attivo.nome);
    await expect(annoScelto(page)).toContainText('Attivo');
    await expect(rigaSezione(page, SEZIONE_SEED).first()).toBeVisible();
    await expect(classiEBambini(page).getByRole('link', { name: bambino.nomeCompleto })).toBeVisible();
    await expect(page.getByRole('main').getByText(sezioneNuova)).toHaveCount(0);
    await expect(formCreaBambino(page)).toBeVisible();

    // Passo all'anno in preparazione.
    await linkAnno(page, preparazione.nome).click();
    await expect(page).toHaveURL(new RegExp(`/admin\\?anno=${preparazione.id}`));
    await expect(annoScelto(page)).toContainText(preparazione.nome);
    await expect(annoScelto(page)).toContainText('In preparazione');
    await expect(rigaSezione(page, sezioneNuova)).toBeVisible();
    await expect(classiEBambini(page).getByRole('heading', { name: sezioneNuova })).toBeVisible();
    await expect(page.getByRole('main').getByText(SEZIONE_SEED, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('main').getByText(bambino.cognome)).toHaveCount(0);
    // L'iscrizione dei bambini al nuovo anno arriva con una issue successiva.
    await expect(formCreaBambino(page)).toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);

    // Un id non valido mostra l'anno attivo.
    await page.goto('/admin?anno=non-valido');
    await expect(annoScelto(page)).toContainText(attivo.nome);
    await expect(annoScelto(page)).toContainText('Attivo');
  });

  test('ANN-04: un anno concluso è in sola lettura', async ({ page }) => {
    test.skip(
      !dbLocaleDisponibile(),
      'un anno concluso si può preparare solo sul database locale (SUPABASE_DB_URL_LOCALE, job e2e della CI)'
    );
    const sezioneVecchia = nomeSezioneUnico('concluso');
    try {
      const concluso = creaAnnoConcluso(sezioneVecchia);

      await page.goto('/admin');
      await linkAnno(page, concluso.nome).click();
      await expect(annoScelto(page)).toContainText(concluso.nome);
      await expect(annoScelto(page)).toContainText('Concluso');
      await expect(rigaSezione(page, sezioneVecchia)).toBeVisible();
      await expect(page.getByRole('main').getByText(SEZIONE_SEED, { exact: true })).toHaveCount(0);

      await expect(formCreaSezione(page)).toHaveCount(0);
      await expect(formCreaBambino(page)).toHaveCount(0);
      for (const nome of ['Crea', 'Salva tipo', 'Disattiva', 'Riattiva', 'Assegna', 'Aggiungi bambino']) {
        await expect(page.getByRole('main').getByRole('button', { name: nome, exact: true })).toHaveCount(0);
      }
      await nessunaViolazioneA11yGrave(page);
    } finally {
      eliminaAnnoConcluso();
    }
  });

  test('ANN-05: ogni sezione appartiene a un anno', async ({ page, adminDb }) => {
    const db = adminDb!;
    const attivo = await annoAttivo(db);
    const preparazione = await creaAnnoInPreparazione(db);
    const nome = nomeSezioneUnico('stesso nome');
    expect(nome.startsWith(PREFISSO_SEZIONE)).toBe(true);

    // Sull'anno attivo: l'anno non si sceglie.
    await page.goto('/admin');
    await expect(annoScelto(page)).toContainText(attivo.nome);
    await expect(formCreaSezione(page).locator('select[name="anno_scolastico_id"]')).toHaveCount(0);
    await creaSezioneDaForm(page, nome);
    await expect(rigaSezione(page, nome)).toHaveCount(1);
    expect((await sezioniPerNome(db, nome)).map((s) => s.anno_scolastico_id)).toEqual([attivo.id]);

    // Sull'anno in preparazione, con lo stesso nome: è un'altra classe.
    await linkAnno(page, preparazione.nome).click();
    await expect(annoScelto(page)).toContainText('In preparazione');
    await expect(navigazioneAnni(page)).toBeVisible();
    await expect(rigaSezione(page, nome)).toHaveCount(0);
    await creaSezioneDaForm(page, nome);
    await expect(alertApp(page)).toHaveCount(0);
    await expect(rigaSezione(page, nome)).toHaveCount(1);

    const sezioni = await sezioniPerNome(db, nome);
    expect(sezioni.map((s) => s.anno_scolastico_id).sort()).toEqual([attivo.id, preparazione.id].sort());

    // L'anno di una sezione non si cambia dopo la creazione.
    const nuova = sezioni.find((s) => s.anno_scolastico_id === preparazione.id)!;
    const { error } = await db.from('sezioni').update({ anno_scolastico_id: attivo.id }).eq('id', nuova.id);
    expect(error).not.toBeNull();
    expect((await sezioniPerNome(db, nome)).find((s) => s.id === nuova.id)?.anno_scolastico_id).toBe(preparazione.id);
  });

  test('ANN-05: un bambino non si assegna a una classe del nuovo anno, nemmeno forzando la richiesta', async ({
    page,
    adminDb,
    bambino,
  }) => {
    const db = adminDb!;
    const preparazione = await creaAnnoInPreparazione(db);
    const nome = nomeSezioneUnico('non assegnabile');
    const sezioneId = await creaSezioneDiAnno(db, preparazione.id, nome);
    const sezioneDelBambino = async () =>
      (await db.from('bambini').select('sezione_id').eq('id', bambino.id).single()).data?.sezione_id;

    const rifiutato = () => expect(alertApp(page)).toContainText(ERRORE_SEZIONE_NON_ATTIVA);

    await test.step('dalla scheda del bambino', async () => {
      await page.goto(`/admin/bambini/${bambino.id}`);
      await forzaSezione(page.locator('select[name="sezione_id"]'), nome, sezioneId);
      await clickEAttendiAzione(page, page.getByRole('button', { name: 'Salva modifiche' }));
      await rifiutato();
      expect(await sezioneDelBambino()).toBe(SEZIONE_FIXTURE_ID);
    });

    await test.step('creando un bambino', async () => {
      const cognome = `E2eForzato${Date.now()}`;
      await page.goto('/admin');
      const form = formCreaBambino(page);
      await form.getByPlaceholder('Nome', { exact: true }).fill('Forzato');
      await form.getByPlaceholder('Cognome').fill(cognome);
      await form.getByLabel('Data di nascita').fill('2021-01-01');
      await form.getByLabel('Sesso').selectOption('F');
      await forzaSezione(form.locator('select[name="sezione_id"]'), nome, sezioneId);
      await clickEAttendiAzione(page, form.getByRole('button', { name: 'Aggiungi bambino' }));
      await rifiutato();
      const { data } = await db.from('bambini').select('id').eq('cognome', cognome);
      expect(data).toEqual([]);
    });

    await test.step('assegnando un bambino senza classe', async () => {
      const { error } = await db.from('bambini').update({ sezione_id: null }).eq('id', bambino.id);
      expect(error).toBeNull();
      await page.goto('/admin');
      const riga = page.locator('#bambini-senza-classe li', { hasText: bambino.cognome });
      await forzaSezione(riga.locator('select[name="sezione_id"]'), nome, sezioneId);
      await clickEAttendiAzione(page, riga.getByRole('button', { name: 'Assegna' }));
      await rifiutato();
      expect(await sezioneDelBambino()).toBeNull();
    });
  });

  test('ANN-05: una maestra non si assegna a una classe del nuovo anno, nemmeno forzando la richiesta', async ({
    page,
    adminDb,
  }) => {
    const db = adminDb!;
    const preparazione = await creaAnnoInPreparazione(db);
    const nome = nomeSezioneUnico('senza maestre');
    const sezioneId = await creaSezioneDiAnno(db, preparazione.id, nome);

    await page.goto(PERCORSO_UTENTI);
    const tendinaSezione = page.locator('select[name="sezione_id"]');
    await expect(tendinaSezione.locator('option', { hasText: SEZIONE_SEED })).not.toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);

    await page.locator('select[name="maestra_id"]').selectOption({ index: 1 });
    await forzaSezione(tendinaSezione, nome, sezioneId);
    await clickEAttendiAzione(page, page.getByRole('button', { name: 'Assegna', exact: true }));
    await expect(alertApp(page)).toContainText(ERRORE_SEZIONE_NON_ATTIVA);

    const { data, error } = await db.from('maestre_sezioni').select('maestra_id').eq('sezione_id', sezioneId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
