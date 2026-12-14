import { describe, expect, it } from 'vitest';
import {
  componiEmailGiornalieraRojac,
  componiNotificaAsilo,
  elencoBambiniHtml,
  elencoBambiniTesto,
  testoEsitoMailRojac,
} from './emailPastiRojac';

// Specs/61 (issue #456): funzioni pure, nessun I/O.
const riepilogo = {
  data: '14/12/2026',
  pastiBambini: 10,
  pastiInsegnanti: 2,
  bambini: [{ nome: 'Anna Rossi', nota: 'senza glutine' }, { nome: 'Luca Bianchi' }],
  comunicatoDa: 'Maria',
};

describe('componiEmailGiornalieraRojac', () => {
  it('sostituisce tutti i segnaposto, totale compreso', () => {
    const r = componiEmailGiornalieraRojac(
      {
        oggetto: 'Pasti del {{data}}',
        corpo: '{{pasti_bambini}}+{{pasti_insegnanti}}={{totale_pasti}} da {{comunicato_da}}\n{{elenco_bambini}}',
      },
      riepilogo
    );
    expect(r.oggetto).toBe('Pasti del 14/12/2026');
    expect(r.testo).toBe('10+2=12 da Maria\n- Anna Rossi (senza glutine)\n- Luca Bianchi');
    expect(r.html).toBe(
      '10+2=12 da Maria<br><ul><li>Anna Rossi (senza glutine)</li><li>Luca Bianchi</li></ul>'
    );
  });

  it('lascia invariato un segnaposto sconosciuto', () => {
    const r = componiEmailGiornalieraRojac({ oggetto: '{{boh}}', corpo: 'x {{boh}} {{mese}}' }, riepilogo);
    expect(r.oggetto).toBe('{{boh}}');
    expect(r.testo).toBe('x {{boh}} {{mese}}');
    expect(r.html).toBe('x {{boh}} {{mese}}');
  });

  it('escapa modello, nomi e note, e trasforma gli a capo in <br>', () => {
    const r = componiEmailGiornalieraRojac(
      { oggetto: 'o', corpo: '<b>ciao</b> & {{comunicato_da}}\n{{elenco_bambini}}' },
      { ...riepilogo, comunicatoDa: '<i>M</i>', bambini: [{ nome: '<script>x</script>', nota: 'a & "b"' }] }
    );
    expect(r.html).toBe(
      '&lt;b&gt;ciao&lt;/b&gt; &amp; &lt;i&gt;M&lt;/i&gt;<br><ul><li>&lt;script&gt;x&lt;/script&gt; (a &amp; &quot;b&quot;)</li></ul>'
    );
    expect(r.html).not.toContain('<script>');
  });

  it('un valore che contiene un segnaposto non viene sostituito di nuovo', () => {
    const r = componiEmailGiornalieraRojac(
      { oggetto: 'o', corpo: '{{comunicato_da}} {{data}}' },
      { ...riepilogo, comunicatoDa: '{{data}}' }
    );
    expect(r.testo).toBe('{{data}} 14/12/2026');
    expect(r.html).toBe('{{data}} 14/12/2026');
  });
});

describe('elenco bambini', () => {
  it('senza bambini ha un testo esplicito', () => {
    expect(elencoBambiniTesto([])).toBe('Nessun bambino con pasto.');
    expect(elencoBambiniHtml([])).toBe('<p>Nessun bambino con pasto.</p>');
  });

  it('ignora una nota vuota', () => {
    expect(elencoBambiniTesto([{ nome: 'A', nota: '  ' }])).toBe('- A');
    expect(elencoBambiniHtml([{ nome: 'A', nota: null }])).toBe('<ul><li>A</li></ul>');
  });
});

describe('componiNotificaAsilo', () => {
  const dati = { data: '14/12/2026', numeroPasti: 12, comunicatoDa: 'Maria', esito: 'inviata' as const };

  it('sostituisce i segnaposto della notifica', () => {
    const r = componiNotificaAsilo(
      {
        oggetto: 'Pasti — {{data}}',
        corpo: '{{comunicato_da}} ha comunicato {{numero_pasti}} pasti.\n\nMail a Rojac: {{esito_mail_rojac}}',
      },
      dati
    );
    expect(r.oggetto).toBe('Pasti — 14/12/2026');
    expect(r.testo).toBe('Maria ha comunicato 12 pasti.\n\nMail a Rojac: inviata');
    expect(r.html).toBe('Maria ha comunicato 12 pasti.<br><br>Mail a Rojac: inviata');
  });

  it('segnaposto sconosciuto invariato e testo escapato', () => {
    const r = componiNotificaAsilo({ oggetto: 'o', corpo: '<x> {{elenco_bambini}} {{comunicato_da}}' }, {
      ...dati,
      comunicatoDa: 'A&B',
    });
    expect(r.html).toBe('&lt;x&gt; {{elenco_bambini}} A&amp;B');
  });

  it('l\'esito dice "non inviata" in tutti i casi diversi da inviata', () => {
    expect(testoEsitoMailRojac('inviata')).toBe('inviata');
    for (const e of ['fallita', 'data_passata', 'non_configurata'] as const) {
      expect(testoEsitoMailRojac(e)).toMatch(/^non inviata \(/);
    }
  });
});

describe('elenco raggruppato per classe (#457)', () => {
  const bambini = [
    { nome: 'Anna R.', classe: 'Girasoli', nota: 'senza glutine' },
    { nome: 'Luca B.', classe: 'Margherite' },
    { nome: 'Sara C.', classe: 'Girasoli' },
  ];

  it('in testo: un titolo per classe, nell\'ordine di prima comparsa', () => {
    expect(elencoBambiniTesto(bambini)).toBe(
      'Girasoli:\n- Anna R. (senza glutine)\n- Sara C.\n\nMargherite:\n- Luca B.'
    );
  });

  it('in HTML: titolo e lista per classe, con classe e note escapate', () => {
    expect(elencoBambiniHtml([{ nome: 'A', classe: '<b>X</b>', nota: '&' }])).toBe(
      '<p><strong>&lt;b&gt;X&lt;/b&gt;</strong></p><ul><li>A (&amp;)</li></ul>'
    );
  });
});
