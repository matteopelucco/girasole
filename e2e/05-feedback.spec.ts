// Requisito: specs/05 - feedback.md
//
// ATTENZIONE: questi test scrivono davvero in `sezioni`/`bambini` sul progetto Supabase di test — vedi la nota in
// 50-amministrazione_base.spec.ts.
//
// Lo scenario "errore non gestito puntualmente dalla pagina" (error
// boundary globale, app/error.tsx) non ha un test E2E dedicato: per
// osservarlo servirebbe un errore server imprevisto e riproducibile in
// modo deterministico nel flusso presenza/pasto, che condivide un
// form con più azioni per pulsante (vedi Regole in specs/05) — non c'è
// un modo pulito per forzarlo dall'interfaccia senza corrompere dati
// condivisi del progetto di test. Il meccanismo stesso (component
// error.tsx di Next.js) è una convenzione framework, non codice
// applicativo su misura.
import { test, expect } from '@playwright/test';
import {
  formCreaBambino,
  hasCredenziali,
  nessunaViolazioneA11yGrave,
  rigaSezione,
  statoAutenticazione,
  alertApp,
} from './helpers';
import { creaSezioneDaForm, pulsanteCreaSezione } from './pagina-anno-scolastico';

test.describe('05 — Feedback sulle azioni', () => {
  test.use({ storageState: statoAutenticazione('admin') });

  test.beforeEach(async ({ page }) => {
    test.skip(!hasCredenziali('admin'), 'richiede E2E_ADMIN_EMAIL/PASSWORD');
  });

  test('avvio ed esecuzione: il pulsante si disabilita finché il server non risponde', async ({
    page,
  }) => {
    await page.goto('/admin');
    const nome = `Sezione Feedback E2E ${Date.now()}`;
    await page.getByPlaceholder('Nome sezione (es. Girasoli)').fill(nome);
    // Con un tipo: una sezione senza tipo accende l'allarme prezzi per tutti i test (specs/62).
    await page.getByLabel('Tipo', { exact: true }).selectOption('materna');

    // Rallenta la risposta della server action per poter osservare lo
    // stato "in corso", altrimenti troppo rapido da intercettare in un
    // test reale contro Supabase.
    await page.route('**/admin', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((r) => setTimeout(r, 1500));
      }
      await route.continue();
    });

    await pulsanteCreaSezione(page).click();

    const pulsanteInAttesa = page.locator('button[aria-busy="true"]');
    await expect(pulsanteInAttesa).toBeVisible();
    await expect(pulsanteInAttesa).toBeDisabled();

    // Aspetto che la richiesta rallentata dalla route (1.5s) sia
    // arrivata a destinazione prima di rimuovere l'intercettazione:
    // altrimenti route.continue() rischia di essere chiamato su una
    // route già gestita da page.unroute(). Uso rigaSezione (non
    // getByText semplice) perché nome compare anche come <option> nel
    // form Bambini e come <h3> nel gruppo classi (strict mode
    // violation altrimenti — vedi commento su rigaSezione in helpers.ts).
    await expect(rigaSezione(page, nome)).toBeVisible({ timeout: 20_000 });
    await page.unroute('**/admin');
    // Terminata l'azione, il pulsante torna disponibile.
    await expect(page.locator('button[aria-busy="true"]')).toHaveCount(0);
  });

  test('azione riuscita: solo l\'effetto visibile, nessun banner aggiuntivo', async ({ page }) => {
    await page.goto('/admin');
    const nome = `Sezione Riuscita E2E ${Date.now()}`;
    await creaSezioneDaForm(page, nome);

    await expect(rigaSezione(page, nome)).toBeVisible({ timeout: 20_000 });
    await expect(alertApp(page)).toHaveCount(0);
    await nessunaViolazioneA11yGrave(page);
  });

  test('form di modifica senza altro effetto visibile mostra "Ultimo salvataggio"', async ({ page }) => {
    // "Salva" (parte economica) sulla scheda di un bambino appena creato: i valori
    // scritti coincidono con quelli precompilati di default, quindi il
    // form ha esattamente lo stesso aspetto prima e dopo l'invio — solo
    // "Ultimo salvataggio" segnala che è davvero avvenuto (specs/05).
    await page.goto('/admin');
    const cognome = `Feedback${Date.now()}`;
    await page.getByPlaceholder('Nome', { exact: true }).fill('Feedback');
    await page.getByPlaceholder('Cognome').fill(cognome);
    await page.getByLabel('Data di nascita').fill('2021-01-01');
    await page.getByLabel('Sesso').selectOption('F');
    await page.getByRole('button', { name: 'Aggiungi bambino' }).click();

    const link = page.getByRole('link', { name: new RegExp(cognome) });
    await expect(link).toBeVisible({ timeout: 20_000 });
    await link.click();
    await page.waitForURL(/\/admin\/bambini\/.+/);

    // La scheda ha due "Ultimo salvataggio" (anagrafica e costi): quello
    // dell'anagrafica è già valorizzato alla creazione del bambino,
    // quindi guardo solo quello del form dei costi.
    const formCosti = page.locator('form', { has: page.getByRole('button', { name: 'Salva', exact: true }) });
    await expect(formCosti.getByText('Ultimo salvataggio:', { exact: false })).toHaveCount(0);
    await page.getByRole('button', { name: 'Salva', exact: true }).click();

    await expect(formCosti.getByText('Ultimo salvataggio:', { exact: false })).toContainText(
      /\d{2}\/\d{2}\/\d{4} alle \d{2}:\d{2}/,
      { timeout: 20_000 }
    );
  });

  test('azione fallita per validazione: messaggio chiaro vicino al form', async ({ page }) => {
    await page.goto('/admin');
    // Nessun campo dell'app lascia passare dati non validi lato client:
    // rimuovo `required` via JS per verificare la validazione lato
    // server (stesso approccio di 03-utenti-e-ruoli.spec.ts).
    await page.evaluate(() => {
      document
        .querySelectorAll('form input[required]')
        .forEach((el) => el.removeAttribute('required'));
    });

    await pulsanteCreaSezione(page).click();

    const banner = page.getByRole('alert').filter({ hasText: 'Inserisci un nome per la sezione.' });
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await nessunaViolazioneA11yGrave(page);
  });

  test('azione fallita per un errore del server: messaggio chiaro + dettaglio tecnico', async ({
    page,
  }) => {
    const cognome = `E2eErroreServer${Date.now()}`;

    await page.goto('/admin');
    const form = formCreaBambino(page);
    await form.getByPlaceholder('Nome', { exact: true }).fill('Errore');
    await form.getByPlaceholder('Cognome').fill(cognome);
    await form.getByLabel('Data di nascita').fill('2021-01-01');
    // Un valore che la tendina non offre: lo rifiuta il vincolo sul sesso di
    // `bambini` (supabase/migrations/0006_data_types.sql) — un errore reale
    // del database, non simulato, e non viene creato nulla.
    await form.getByLabel('Sesso').evaluate((tendina: HTMLSelectElement) => {
      tendina.add(new Option('Non valido', 'X'));
      tendina.value = 'X';
    });
    await form.getByRole('button', { name: 'Aggiungi bambino' }).click();

    const banner = page.getByRole('alert').filter({ hasText: 'Impossibile salvare il bambino.' });
    await expect(banner).toBeVisible({ timeout: 20_000 });
    // Dettaglio tecnico per il troubleshooting: il messaggio grezzo di Postgres.
    await expect(banner).toContainText(/violates check constraint/i);
    await expect(page.getByRole('link', { name: new RegExp(cognome) })).toHaveCount(0);
  });
});
