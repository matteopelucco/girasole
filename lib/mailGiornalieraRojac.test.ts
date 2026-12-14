import { describe, expect, it } from 'vitest';
import {
  avvisoAnteprimaMailRojac,
  AVVISO_MAIL_ROJAC_FALLITA,
  esitoDopoInvioMail,
  esitoMailRojacValido,
  etichetteBambini,
  improntaMailGiornaliera,
  nomeComunicante,
  oggettoSenzaAcapo,
  previsioneMailRojac,
} from './mailGiornalieraRojac';

// Specs/16 (issue #457): funzioni pure, nessun I/O.
const b = (id: string, nome: string, cognome: string, classe: string | null = 'Girasoli', nota: string | null = null) => ({
  id,
  nome,
  cognome,
  classe,
  nota,
});

describe('etichetteBambini', () => {
  it('nome e iniziale del cognome', () => {
    expect(etichetteBambini([b('1', 'Mario', 'Rossi')]).map((e) => e.nome)).toEqual(['Mario R.']);
  });

  it('più lettere per gli omonimi con la stessa iniziale nella stessa classe', () => {
    const e = etichetteBambini([b('1', 'Mario', 'Rossi'), b('2', 'Mario', 'Russo'), b('3', 'Mario', 'Bianchi')]);
    expect(e.map((x) => x.nome)).toEqual(['Mario Ro.', 'Mario Ru.', 'Mario Bi.']);
  });

  it('la stessa iniziale basta se gli omonimi hanno iniziali diverse', () => {
    const e = etichetteBambini([b('1', 'Mario', 'Rossi'), b('2', 'Mario', 'Bianchi')]);
    expect(e.map((x) => x.nome)).toEqual(['Mario R.', 'Mario B.']);
  });

  it('gli omonimi di classi diverse non si confondono', () => {
    const e = etichetteBambini([b('1', 'Mario', 'Rossi', 'Girasoli'), b('2', 'Mario', 'Russo', 'Margherite')]);
    expect(e.map((x) => x.nome)).toEqual(['Mario R.', 'Mario R.']);
  });

  it('senza badare alle maiuscole', () => {
    const e = etichetteBambini([b('1', 'MARIO', 'Rossi'), b('2', 'mario', 'Russo')]);
    expect(e.map((x) => x.nome)).toEqual(['MARIO Ro.', 'mario Ru.']);
  });

  it('un cognome che è prefisso dell\'altro: si scrive intero, senza punto', () => {
    const e = etichetteBambini([b('1', 'Mario', 'Ros'), b('2', 'Mario', 'Rossi')]);
    expect(e.map((x) => x.nome)).toEqual(['Mario Ros', 'Mario Ross.']);
  });

  it('bambini identici restano uguali; classe e nota passano', () => {
    const e = etichetteBambini([b('1', 'Mario', 'Rossi', 'A', 'senza glutine'), b('2', 'Mario', 'Rossi', 'A')]);
    expect(e).toEqual([
      { nome: 'Mario R.', nota: 'senza glutine', classe: 'A' },
      { nome: 'Mario R.', nota: null, classe: 'A' },
    ]);
  });

  it('cognome di una lettera: scritto intero', () => {
    expect(etichetteBambini([b('1', 'Mario', 'R')]).map((x) => x.nome)).toEqual(['Mario R']);
  });
});

describe('oggettoSenzaAcapo', () => {
  it('toglie \\r e \\n (header injection)', () => {
    const oggetto = oggettoSenzaAcapo('Pasti\r\nBcc: evil@example.com\nX: y\rZ');
    expect(oggetto).not.toMatch(/[\r\n]/);
    expect(oggetto).toBe('Pasti Bcc: evil@example.com X: y Z');
  });

  it('toglie anche i separatori di riga Unicode', () => {
    expect(oggettoSenzaAcapo('a\u2028b\u2029c\u0085d')).toBe('a b c d');
  });

  it('lascia invariato un oggetto normale', () => {
    expect(oggettoSenzaAcapo('Pasti del 14/12/2026 — Asilo Sartorio')).toBe('Pasti del 14/12/2026 — Asilo Sartorio');
  });
});

describe('improntaMailGiornaliera', () => {
  const base = {
    data: '2026-12-14',
    numeroPasti: 2,
    bambini: [
      { nome: 'Anna R.', classe: 'A', nota: 'senza glutine' },
      { nome: 'Luca B.', classe: 'A', nota: null },
    ],
    modello: { oggetto: 'o', corpo: 'c' },
    comunicatoDa: 'Maria',
  };

  it('è un SHA-256 esadecimale, stabile', () => {
    expect(improntaMailGiornaliera(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(improntaMailGiornaliera(structuredClone(base))).toBe(improntaMailGiornaliera(base));
  });

  it('cambia se cambia la data, il numero, un nome, la nota, la classe, il modello o chi comunica', () => {
    const riferimento = improntaMailGiornaliera(base);
    const varianti = [
      { ...base, data: '2026-12-15' },
      { ...base, numeroPasti: 3 },
      { ...base, bambini: [{ ...base.bambini[0], nome: 'Anna S.' }, base.bambini[1]] },
      { ...base, bambini: [{ ...base.bambini[0], nota: 'altro' }, base.bambini[1]] },
      { ...base, bambini: [{ ...base.bambini[0], classe: 'B' }, base.bambini[1]] },
      { ...base, bambini: [base.bambini[1], base.bambini[0]] },
      { ...base, modello: { oggetto: 'o2', corpo: 'c' } },
      { ...base, modello: { oggetto: 'o', corpo: 'c2' } },
      { ...base, comunicatoDa: 'Giulia' },
    ];
    for (const v of varianti) expect(improntaMailGiornaliera(v)).not.toBe(riferimento);
  });

  it('una nota vuota o di soli spazi vale come nessuna nota', () => {
    const conVuota = { ...base, bambini: [{ ...base.bambini[0], nota: '  ' }, base.bambini[1]] };
    const senza = { ...base, bambini: [{ ...base.bambini[0], nota: null }, base.bambini[1]] };
    expect(improntaMailGiornaliera(conVuota)).toBe(improntaMailGiornaliera(senza));
  });

  it('i campi non si confondono tra loro', () => {
    const a = { ...base, modello: { oggetto: 'ab', corpo: 'c' } };
    const c = { ...base, modello: { oggetto: 'a', corpo: 'bc' } };
    expect(improntaMailGiornaliera(a)).not.toBe(improntaMailGiornaliera(c));
  });
});

describe('nomeComunicante', () => {
  it('nome e cognome, altrimenti email, altrimenti "Sconosciuto"', () => {
    expect(nomeComunicante({ nome: 'Maria', cognome: 'Verdi' }, 'm@example.test')).toBe('Maria Verdi');
    expect(nomeComunicante({ nome: '', cognome: '' }, 'm@example.test')).toBe('m@example.test');
    expect(nomeComunicante(null, null)).toBe('Sconosciuto');
  });
});

describe('previsione ed esito della mail', () => {
  it('parte solo se la data è oggi e Rojac è configurato', () => {
    expect(previsioneMailRojac('2026-12-14', '2026-12-14', 'r@example.test')).toBe('si_invia');
    expect(previsioneMailRojac('2026-12-13', '2026-12-14', 'r@example.test')).toBe('data_passata');
    expect(previsioneMailRojac('2026-12-13', '2026-12-14', null)).toBe('data_passata');
    expect(previsioneMailRojac('2026-12-14', '2026-12-14', null)).toBe('non_configurata');
  });

  it('l\'esito dipende dall\'invio solo se la mail era prevista', () => {
    expect(esitoDopoInvioMail('si_invia', true)).toBe('inviata');
    expect(esitoDopoInvioMail('si_invia', false)).toBe('fallita');
    expect(esitoDopoInvioMail('data_passata', true)).toBe('data_passata');
    expect(esitoDopoInvioMail('non_configurata', false)).toBe('non_configurata');
  });

  it('riconosce solo i quattro esiti', () => {
    expect(esitoMailRojacValido('fallita')).toBe(true);
    expect(esitoMailRojacValido('boh')).toBe(false);
    expect(esitoMailRojacValido(null)).toBe(false);
  });

  it('l\'avviso di invio fallito riporta il telefono di Rojac', () => {
    expect(AVVISO_MAIL_ROJAC_FALLITA).toContain('0331 955630');
    expect(avvisoAnteprimaMailRojac('non_configurata')).toContain('0331 955630');
    expect(avvisoAnteprimaMailRojac('si_invia')).toBeNull();
    expect(avvisoAnteprimaMailRojac('data_passata')).toContain('non parte');
  });
});
