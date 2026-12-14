// Selettori e2e per "Modelli email Rojac" (`/admin/rojac/template`,
// specs/61, issue #456).
//
// STRUTTURA ATTESA: h1 "Modelli email Rojac" e tre sezioni (ruolo "region")
// con il nome del modello: "Mail mensile a Rojac", "Mail giornaliera a
// Rojac", "Notifica all'asilo". Ogni sezione ha i propri segnaposto in un
// paragrafo `p.font-mono`, i campi "Oggetto" e "Corpo", il pulsante "Salva
// modello" e, dopo un salvataggio, "Ultimo salvataggio:".
import { expect, type Locator, type Page } from '@playwright/test';

export const PAGINA_MODELLI_ROJAC = '/admin/rojac/template';

export type ModelloRojac = 'mensile' | 'giornaliero' | 'notifica';

const NOME_SEZIONE: Record<ModelloRojac, string> = {
  mensile: 'Mail mensile a Rojac',
  giornaliero: 'Mail giornaliera a Rojac',
  notifica: "Notifica all'asilo",
};

export const SEGNAPOSTI_ATTESI: Record<ModelloRojac, string[]> = {
  mensile: ['{{mese}}', '{{pasti_bambini}}', '{{pasti_insegnanti}}', '{{giorni_scuola}}', '{{totale_pasti}}'],
  giornaliero: [
    '{{data}}',
    '{{pasti_bambini}}',
    '{{pasti_insegnanti}}',
    '{{totale_pasti}}',
    '{{elenco_bambini}}',
    '{{comunicato_da}}',
  ],
  notifica: ['{{data}}', '{{numero_pasti}}', '{{comunicato_da}}', '{{esito_mail_rojac}}'],
};

export function sezioneModello(page: Page, modello: ModelloRojac): Locator {
  return page.getByRole('region', { name: NOME_SEZIONE[modello] });
}

export async function leggiModello(page: Page, modello: ModelloRojac) {
  const sezione = sezioneModello(page, modello);
  return {
    oggetto: await sezione.getByLabel('Oggetto').inputValue(),
    corpo: await sezione.getByLabel('Corpo').inputValue(),
  };
}

export async function salvaModello(
  page: Page,
  modello: ModelloRojac,
  valori: { oggetto: string; corpo: string }
) {
  const sezione = sezioneModello(page, modello);
  await sezione.getByLabel('Oggetto').fill(valori.oggetto);
  await sezione.getByLabel('Corpo').fill(valori.corpo);
  await sezione.getByRole('button', { name: 'Salva modello' }).click();
}

// Salva un modello, esegue `verifica` e ripristina il testo originale anche
// se la verifica fallisce (le righe uniche sono condivise con gli altri test).
export async function conModelloModificato(
  page: Page,
  modello: ModelloRojac,
  nuovi: { oggetto: string; corpo: string },
  verifica: () => Promise<void>
) {
  await page.goto(PAGINA_MODELLI_ROJAC);
  const originale = await leggiModello(page, modello);
  try {
    await salvaModello(page, modello, nuovi);
    await expect(sezioneModello(page, modello).getByText(/Ultimo salvataggio:/)).toBeVisible({ timeout: 20_000 });
    await verifica();
  } finally {
    await page.goto(PAGINA_MODELLI_ROJAC);
    await salvaModello(page, modello, originale);
    await expect(sezioneModello(page, modello).getByText(/Ultimo salvataggio:/)).toBeVisible({ timeout: 20_000 });
  }
}
