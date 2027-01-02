// Requisito: specs/04 - data-types.md
//
// ATTENZIONE: questi test scrivono davvero in `anni_scolastici`/
// `sezioni`/`bambini`/`profili` sul progetto Supabase di test — vedi la
// nota in 50-amministrazione_base.spec.ts.
import { test, expect } from '@playwright/test';
import {
  eliminaUtenteDaScheda,
  formCreaBambino,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  rigaSezione,
  statoAutenticazione,
} from './helpers';
import {
  annoAttivo,
  annoScelto,
  creaSezioneDaForm,
  navigazioneAnni,
  pulsanteCreaSezione,
  sezioniPerNome,
} from './pagina-anno-scolastico';
import { accediComeAdminDb } from './fixture-bambino';
import { formCreaSezione } from './pagina-prezzi';

test.describe('04 — Tipi di dato ed entità', () => {
  test.use({ storageState: statoAutenticazione('admin') });

  test.beforeEach(async ({ page }) => {
    test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
  });

  test('/admin: sezione "Anni scolastici" presente + accessibilità', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Anni scolastici' })).toBeVisible();
    await nessunaViolazioneA11yGrave(page);
  });

  // La creazione vera è provata una sola volta, in 65-anno-scolastico.spec.ts
  // (ANN-02, ANN-03): può esistere un solo anno in preparazione in tutto il
  // database e i file girano in parallelo. Qui si controlla che l'anno attivo
  // sia mostrato con il suo stato.
  test('admin crea un anno scolastico (creazione coperta da ANN-02 e ANN-03)', async ({ page }) => {
    await page.goto('/admin');
    await expect(annoScelto(page)).toContainText('Attivo');
    await expect(navigazioneAnni(page).getByRole('link').first()).toBeVisible();
  });

  test('admin crea una classe con anno scolastico', async ({ page }) => {
    const db = await accediComeAdminDb();
    test.skip(!db, 'richiede le variabili Supabase');
    const attivo = await annoAttivo(db!);
    const nomeSezione = `Sezione E2E ${Date.now()}`;

    await page.goto('/admin');
    await expect(annoScelto(page)).toContainText(attivo.nome);
    // L'anno è quello che sto guardando: non si sceglie.
    await expect(formCreaSezione(page).locator('select[name="anno_scolastico_id"]')).toHaveCount(0);
    await creaSezioneDaForm(page, nomeSezione);

    await expect(rigaSezione(page, nomeSezione)).toBeVisible({ timeout: 20_000 });
    expect((await sezioniPerNome(db!, nomeSezione)).map((s) => s.anno_scolastico_id)).toEqual([attivo.id]);
  });

  test('admin disattiva e riattiva una classe', async ({ page }) => {
    await page.goto('/admin');
    const nomeSezione = `Sezione Toggle E2E ${Date.now()}`;
    await page.getByPlaceholder('Nome sezione (es. Girasoli)').fill(nomeSezione);
    // Con un tipo: una sezione senza tipo accende l'allarme prezzi per tutti i test (specs/62).
    await page.getByLabel('Tipo', { exact: true }).selectOption('materna');
    await pulsanteCreaSezione(page).click();

    const riga = rigaSezione(page, nomeSezione);
    await expect(riga).toBeVisible({ timeout: 20_000 });
    await riga.getByRole('button', { name: 'Disattiva', exact: true }).click();
    await expect(riga.getByText('non attiva')).toBeVisible({ timeout: 20_000 });

    await riga.getByRole('button', { name: 'Riattiva' }).click();
    await expect(riga.getByText('non attiva')).toHaveCount(0, { timeout: 20_000 });
  });

  test('admin inserisce un alunno con data di nascita e sesso', async ({ page }) => {
    await page.goto('/admin');
    const form = formCreaBambino(page);
    const opzioniSezione = form.locator('select[name="sezione_id"] option:not([value=""])');
    test.skip((await opzioniSezione.count()) === 0, 'nessuna sezione disponibile, crea prima una sezione');

    const cognome = `E2eAlunno${Date.now()}`;
    // { exact: true }: senza, "Nome" combacerebbe anche con "Nome
    // sezione (es. Girasoli)" e persino
    // "Cognome" (contiene "nome" come sottostringa case-insensitive).
    await page.getByPlaceholder('Nome', { exact: true }).fill('Alunno');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-05-10');
    await page.getByLabel('Sesso').selectOption('M');
    await form.locator('select[name="sezione_id"]').selectOption({ index: 1 });
    await page.getByPlaceholder('Altre note (opzionale)').fill('Nota E2E');
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();

    await expect(page.getByText(cognome, { exact: false })).toBeVisible({ timeout: 20_000 });
  });

  test('impedire un alunno duplicato (stesso nome, cognome e data di nascita)', async ({ page }) => {
    await page.goto('/admin');
    const form = formCreaBambino(page);
    const opzioniSezione = form.locator('select[name="sezione_id"] option:not([value=""])');
    test.skip((await opzioniSezione.count()) === 0, 'nessuna sezione disponibile, crea prima una sezione');

    const nome = 'Gemello';
    const cognome = `E2eDuplicato${Date.now()}`;
    const dataNascita = '2019-03-15';

    await page.getByPlaceholder('Nome', { exact: true }).fill(nome);
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill(dataNascita);
    await page.getByLabel('Sesso').selectOption('M');
    await form.locator('select[name="sezione_id"]').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();
    await expect(page.getByText(cognome, { exact: false })).toBeVisible({ timeout: 20_000 });

    // Ripeto con nome/cognome in maiuscolo (il confronto è case-insensitive)
    // e la stessa identica data di nascita: deve essere rifiutato.
    await page.getByPlaceholder('Nome', { exact: true }).fill(nome.toUpperCase());
    await page.getByPlaceholder('Cognome').fill(cognome.toUpperCase());
    await page.getByLabel('Data di nascita').fill(dataNascita);
    await page.getByLabel('Sesso').selectOption('M');
    await form.locator('select[name="sezione_id"]').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();

    const banner = page.getByRole('alert').filter({ hasText: /esiste già/i });
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(cognome, { exact: false })).toHaveCount(1);
  });

  test('admin aggiunge indirizzo e note a un utente in fase di creazione', async ({ page }) => {
    const email = `e2e-indirizzo-${Date.now()}@example.com`;

    await page.goto('/admin/maestre');
    await page.getByPlaceholder('Nome').first().fill('Indirizzo');
    await page.getByPlaceholder('Cognome').first().fill('E2E');
    await page.getByPlaceholder('Email').fill(email);
    await page.getByPlaceholder('Telefono').first().fill('3331234567');
    await page.getByPlaceholder('Indirizzo di residenza (opzionale)').fill('Via Test 1, Torino');
    await page.getByPlaceholder('Note (opzionale)').first().fill('Nota utente E2E');
    await page.getByPlaceholder('Password', { exact: true }).fill('PasswordE2E!1');
    await page.getByPlaceholder('Conferma password').fill('PasswordE2E!1');
    await page.getByRole('button', { name: 'Crea utente' }).click();

    // Nessun banner di successo (specs/05, "l'effetto è la conferma"):
    // la riga del nuovo utente nell'elenco è la conferma.
    const riga = page.getByText(email, { exact: false }).locator('..');
    await expect(riga).toBeVisible({ timeout: 20_000 });
    await expect(riga.locator('input[name="indirizzo_residenza"]')).toHaveValue('Via Test 1, Torino');
    await expect(riga.locator('input[name="note"]')).toHaveValue('Nota utente E2E');

    // Pulizia: elimino l'utente creato per questo test.
    await eliminaUtenteDaScheda(page, riga);
  });
});
