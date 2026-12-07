// Requisiti: specs/60 - pagamenti-bambino.md (ISC-07..ISC-15, "Regole" sulla
// quota di iscrizione) e specs/59 - verifica-bonifico-retta.md (ISC-17, ISC-18,
// ISC-20). Issue #441.
//
// Contratto atteso da `lib/quotaIscrizione.ts` (logica pura, niente DB):
//   type StatoQuota = 'in_attesa' | 'corretto' | 'importo_diverso'
//   type RegistrazioneQuota = { stato: StatoQuota; importo_atteso: number | string | null }
//   quotaPagata(stato)                      -> boolean
//   esitoRigaQuota({ registrazione, bambinoAttivo, annoInizio, annoRiferimento, prezzoAttuale })
//                                           -> 'riga' | 'non_impostata' | 'nessuna'
//   importoQuota(registrazione, prezzoAttuale) -> number | null
//   totaleAnnoConQuota(comunicazioni, importoQuota) -> { totale, diCuiQuota }
//   statoQuotaInBreve({ stato, nota })      -> { etichetta, tono, conNota }
//   validaImportoRicevuto(testo)            -> { ok: true, valore } | { ok: false, messaggio }
//   validaNotaBonifico(testo)               -> { ok: true, valore } | { ok: false, messaggio }
import { describe, expect, it } from 'vitest';
import {
  annoQuotaAmmesso,
  esitoRigaQuota,
  importoQuota,
  quotaPagata,
  statoQuotaInBreve,
  totaleAnnoConQuota,
  validaImportoRicevuto,
  validaNotaBonifico,
  type RegistrazioneQuota,
} from './quotaIscrizione';

const IN_ATTESA: RegistrazioneQuota = { stato: 'in_attesa', importo_atteso: null };
const CORRETTA: RegistrazioneQuota = { stato: 'corretto', importo_atteso: '112.00' };
const DIVERSA: RegistrazioneQuota = { stato: 'importo_diverso', importo_atteso: 112 };

const attivoRiferimento = { bambinoAttivo: true, annoInizio: 2026, annoRiferimento: 2026 };

describe('quotaPagata', () => {
  it('è pagata se corretta o con importo diverso, non se in attesa', () => {
    expect(quotaPagata('corretto')).toBe(true);
    expect(quotaPagata('importo_diverso')).toBe(true);
    expect(quotaPagata('in_attesa')).toBe(false);
  });
});

describe('esitoRigaQuota (ISC-07, ISC-08, ISC-09, ISC-13, ISC-14)', () => {
  it('ISC-07: bambino attivo, anno di riferimento, prezzo > 0, nessuna registrazione: la riga c\'è', () => {
    expect(esitoRigaQuota({ ...attivoRiferimento, registrazione: null, prezzoAttuale: 112 })).toBe('riga');
  });

  it('ISC-08: con prezzo 0 e nessuna registrazione la riga non compare', () => {
    expect(esitoRigaQuota({ ...attivoRiferimento, registrazione: null, prezzoAttuale: 0 })).toBe('nessuna');
  });

  it('ISC-09: con prezzo mancante e nessuna registrazione si avvisa "non impostata"', () => {
    expect(esitoRigaQuota({ ...attivoRiferimento, registrazione: null, prezzoAttuale: null })).toBe('non_impostata');
  });

  it('ISC-09/ISC-14: con prezzo mancante o 0 una registrazione esistente resta visibile', () => {
    for (const registrazione of [IN_ATTESA, CORRETTA, DIVERSA]) {
      expect(esitoRigaQuota({ ...attivoRiferimento, registrazione, prezzoAttuale: null })).toBe('riga');
      expect(esitoRigaQuota({ ...attivoRiferimento, registrazione, prezzoAttuale: 0 })).toBe('riga');
    }
  });

  it('ISC-13: bambino non attivo senza registrazione: nessuna riga e nessun avviso', () => {
    const base = { ...attivoRiferimento, bambinoAttivo: false, registrazione: null };
    expect(esitoRigaQuota({ ...base, prezzoAttuale: 112 })).toBe('nessuna');
    expect(esitoRigaQuota({ ...base, prezzoAttuale: null })).toBe('nessuna');
  });

  it('ISC-13: anno diverso dal riferimento senza registrazione: nessuna riga e nessun avviso', () => {
    const base = { bambinoAttivo: true, annoInizio: 2025, annoRiferimento: 2026, registrazione: null };
    expect(esitoRigaQuota({ ...base, prezzoAttuale: 112 })).toBe('nessuna');
    expect(esitoRigaQuota({ ...base, prezzoAttuale: null })).toBe('nessuna');
  });

  it('ISC-13: bambino non attivo o anno passato con registrazione: la riga c\'è (storico)', () => {
    expect(
      esitoRigaQuota({ bambinoAttivo: false, annoInizio: 2026, annoRiferimento: 2026, registrazione: CORRETTA, prezzoAttuale: 112 })
    ).toBe('riga');
    expect(
      esitoRigaQuota({ bambinoAttivo: true, annoInizio: 2024, annoRiferimento: 2026, registrazione: DIVERSA, prezzoAttuale: 0 })
    ).toBe('riga');
  });
});

describe('importoQuota (ISC-11, ISC-12, ISC-15)', () => {
  it('ISC-11/ISC-15: se pagata conta l\'importo atteso salvato, anche se il prezzo è cambiato', () => {
    expect(importoQuota(CORRETTA, 120)).toBe(112);
    expect(importoQuota(CORRETTA, 0)).toBe(112);
    expect(importoQuota(CORRETTA, null)).toBe(112);
  });

  it('ISC-12: con importo diverso conta l\'importo atteso, non quello ricevuto', () => {
    expect(importoQuota(DIVERSA, 120)).toBe(112);
  });

  it('ISC-11: se "Da verificare" (in attesa o senza registrazione) conta il prezzo attuale', () => {
    expect(importoQuota(null, 112)).toBe(112);
    expect(importoQuota(IN_ATTESA, 120)).toBe(120);
  });

  it('ISC-08/ISC-09: senza registrazione e senza prezzo valido non c\'è nessun importo', () => {
    expect(importoQuota(null, null)).toBeNull();
    expect(importoQuota(IN_ATTESA, null)).toBeNull();
    expect(importoQuota(null, 0)).toBeNull();
  });
});

describe('totaleAnnoConQuota (ISC-08, ISC-11)', () => {
  it('ISC-11: 410 + 400 + 112 = 922, "di cui quota" 112', () => {
    expect(totaleAnnoConQuota([{ totale: '410.00' }, { totale: 400 }], 112)).toEqual({ totale: 922, diCuiQuota: 112 });
  });

  it('ISC-11: senza mesi comunicati il totale è la sola quota', () => {
    expect(totaleAnnoConQuota([], 112)).toEqual({ totale: 112, diCuiQuota: 112 });
  });

  it('ISC-08: senza quota il totale è la sola somma dei mesi e non c\'è "di cui"', () => {
    expect(totaleAnnoConQuota([{ totale: 410 }, { totale: 400 }], null)).toEqual({ totale: 810, diCuiQuota: null });
    expect(totaleAnnoConQuota([], null)).toEqual({ totale: 0, diCuiQuota: null });
  });

  it('arrotonda al centesimo senza errori di virgola mobile', () => {
    expect(totaleAnnoConQuota([{ totale: 410.1 }, { totale: 400.2 }], 112.05).totale).toBe(922.35);
  });
});

describe('statoQuotaInBreve (ISC-10)', () => {
  it('usa le stesse parole dello stato dei mesi (PAG-25)', () => {
    expect(statoQuotaInBreve({ stato: 'in_attesa', nota: null })).toMatchObject({ etichetta: 'Da verificare', tono: 'neutro' });
    expect(statoQuotaInBreve({ stato: 'corretto', nota: null })).toMatchObject({ etichetta: 'Pagato', tono: 'successo' });
    expect(statoQuotaInBreve({ stato: 'importo_diverso', nota: null })).toMatchObject({
      etichetta: 'Pagato, importo diverso',
      tono: 'attenzione',
    });
  });

  it('"Nota" solo se la nota privata ha del testo (gli spazi non contano)', () => {
    expect(statoQuotaInBreve({ stato: 'in_attesa', nota: 'Pagherà a mano' }).conNota).toBe(true);
    expect(statoQuotaInBreve({ stato: 'in_attesa', nota: '   ' }).conNota).toBe(false);
    expect(statoQuotaInBreve({ stato: 'in_attesa', nota: null }).conNota).toBe(false);
  });
});

describe('validaImportoRicevuto (ISC-17, ISC-18)', () => {
  it('accetta importi positivi fino a 9999,99 con al più due decimali (virgola o punto)', () => {
    expect(validaImportoRicevuto('100')).toEqual({ ok: true, valore: 100 });
    expect(validaImportoRicevuto('100,50')).toEqual({ ok: true, valore: 100.5 });
    expect(validaImportoRicevuto('100.5')).toEqual({ ok: true, valore: 100.5 });
    expect(validaImportoRicevuto(' 112 ')).toEqual({ ok: true, valore: 112 });
    expect(validaImportoRicevuto('0,01')).toEqual({ ok: true, valore: 0.01 });
    expect(validaImportoRicevuto('9999,99')).toEqual({ ok: true, valore: 9999.99 });
  });

  it('ISC-18: rifiuta vuoto, non numerico, zero, negativo, tre decimali, oltre 9999,99', () => {
    for (const testo of ['', '   ', 'abc', '1e2', '0', '0,00', '-5', '10000', '9999,991', '100,123']) {
      const esito = validaImportoRicevuto(testo);
      expect(esito.ok, `"${testo}" doveva essere rifiutato`).toBe(false);
      if (!esito.ok) expect(esito.messaggio.length).toBeGreaterThan(0);
    }
  });
});

describe('validaNotaBonifico (ISC-17, ISC-18)', () => {
  it('ISC-18: la nota è obbligatoria, anche solo spazi è rifiutata', () => {
    for (const testo of ['', '   ', '\n\t']) {
      expect(validaNotaBonifico(testo)).toEqual({ ok: false, messaggio: 'Scrivi una nota che spieghi la differenza.' });
    }
  });

  it('accetta una nota e toglie gli spazi ai bordi', () => {
    expect(validaNotaBonifico('  Bonifico incompleto ')).toEqual({ ok: true, valore: 'Bonifico incompleto' });
  });

  it('ammette 500 caratteri e rifiuta 501', () => {
    expect(validaNotaBonifico('x'.repeat(500)).ok).toBe(true);
    expect(validaNotaBonifico('x'.repeat(501))).toEqual({
      ok: false,
      messaggio: 'La nota può avere al massimo 500 caratteri.',
    });
  });
});

describe('annoQuotaAmmesso', () => {
  it('ammette dal 2000 fino all\'anno di riferimento', () => {
    expect(annoQuotaAmmesso(2000, 2026)).toBe(true);
    expect(annoQuotaAmmesso(2026, 2026)).toBe(true);
  });

  it('rifiuta anni futuri, troppo vecchi, non interi o non numerici', () => {
    for (const anno of [2027, 9999, 1999, 2026.5, Number.NaN, '2026', null, undefined]) {
      expect(annoQuotaAmmesso(anno, 2026)).toBe(false);
    }
  });
});
