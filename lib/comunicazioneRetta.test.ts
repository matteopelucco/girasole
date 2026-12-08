import { describe, expect, it } from 'vitest';
import {
  calcolaDifferenzaBonifico,
  TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO,
  calcolaPromemoriaIscrizione,
  calcolaRiepilogoRetta,
  corpoEmailHtmlRetta,
  corpoTestoRetta,
  formattaImporto,
  giorniAperturaMese,
  meseRettaRichiesto,
  quotaIscrizioneDaPagare,
  sostituisciPlaceholder,
  testoPromemoriaIscrizione,
  testoRiepilogoIscrizioneDaPagare,
} from './comunicazioneRetta';

describe('meseRettaRichiesto', () => {
  it('senza richiesta usa il mese corrente', () => {
    expect(meseRettaRichiesto(undefined, '2026-09')).toBe('2026-09');
  });

  it('un formato non valido usa il mese corrente', () => {
    expect(meseRettaRichiesto('non-un-mese', '2026-09')).toBe('2026-09');
    expect(meseRettaRichiesto('2026-09-01', '2026-09')).toBe('2026-09');
  });

  it('un mese passato valido viene accettato', () => {
    expect(meseRettaRichiesto('2026-07', '2026-09')).toBe('2026-07');
  });

  it('il mese corrente richiesto esplicitamente viene accettato', () => {
    expect(meseRettaRichiesto('2026-09', '2026-09')).toBe('2026-09');
  });

  it('un mese futuro viene clampato al mese corrente', () => {
    expect(meseRettaRichiesto('2026-12', '2026-09')).toBe('2026-09');
  });
});

// giorniAperturaMese è pura (nessun I/O): copre weekend, giorni di
// chiusura registrati e mesi senza nessuna chiusura di specs/56 -
// comunicazione-retta-mensile.md.
describe('giorniAperturaMese', () => {
  it('settembre 2026 (22 giorni feriali) senza nessuna chiusura registrata', () => {
    expect(giorniAperturaMese('2026-09', [])).toBe(22);
  });

  it('sottrae un giorno di chiusura infrasettimanale registrato', () => {
    const chiusure = [{ id: '1', dataInizio: '2026-09-08', dataFine: '2026-09-08', nota: 'Festa' }];
    expect(giorniAperturaMese('2026-09', chiusure)).toBe(21);
  });

  it('un giorno di chiusura di weekend non sottrae nulla in più (già escluso)', () => {
    // Il 5 settembre 2026 è sabato.
    const chiusure = [{ id: '1', dataInizio: '2026-09-05', dataFine: '2026-09-05', nota: null }];
    expect(giorniAperturaMese('2026-09', chiusure)).toBe(22);
  });

  it('una chiusura di più giorni sottrae tutti i giorni feriali coperti', () => {
    // 24-31 dicembre 2026: include il weekend 26-27.
    const chiusure = [{ id: '1', dataInizio: '2026-12-24', dataFine: '2026-12-31', nota: 'Vacanze' }];
    // Dicembre 2026 ha 23 giorni feriali; la chiusura copre 24,25,28,29,30,31 (6 feriali).
    expect(giorniAperturaMese('2026-12', chiusure)).toBe(17);
  });
});

describe('calcolaRiepilogoRetta', () => {
  const base = {
    prezzoMensile: 250,
    prezzoBuonoPasto: 5,
    giorniAperturaMeseCorrente: 20,
    pastiPotenzialiMesePrecedente: 0,
    pastiEffettiviMesePrecedente: 0,
    marcaDaBollo: 0,
    preAsiloRichiesto: false,
    prezzoPreAsilo: 0,
    postAsiloRichiesto: false,
    prezzoPostAsilo: 0,
    costiExtra: 0,
    creditoDebito: 0,
    gettoniPreAsilo: 0,
    gettoniPostAsilo: 0,
  };

  it('solo retta e pasti proiettati, nessun extra', () => {
    const riepilogo = calcolaRiepilogoRetta(base);
    expect(riepilogo).toEqual({
      rettaMensile: 250,
      costoPasti: 100,
      conguaglioPasti: 0,
      marcaDaBollo: 0,
      costoPreAsilo: 0,
      costoPostAsilo: 0,
      costiExtra: 0,
      creditoDebito: 0,
      gettoniPreAsilo: 0,
      gettoniPostAsilo: 0,
      totale: 350,
    });
  });

  it('la marca da bollo si somma al totale', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, marcaDaBollo: 2 });
    expect(riepilogo.marcaDaBollo).toBe(2);
    expect(riepilogo.totale).toBe(352);
  });

  it('il conguaglio pasti è negativo: (pasti potenziali − effettivi) × prezzo del buono pasto', () => {
    const riepilogo = calcolaRiepilogoRetta({
      ...base,
      pastiPotenzialiMesePrecedente: 18,
      pastiEffettiviMesePrecedente: 11,
    });
    expect(riepilogo.conguaglioPasti).toBe(-35);
    expect(riepilogo.totale).toBe(315);
  });

  it('il conguaglio pasti è zero se i pasti effettivi uguagliano i potenziali', () => {
    const riepilogo = calcolaRiepilogoRetta({
      ...base,
      pastiPotenzialiMesePrecedente: 18,
      pastiEffettiviMesePrecedente: 18,
    });
    expect(riepilogo.conguaglioPasti).toBe(0);
    expect(riepilogo.totale).toBe(350);
  });

  it('senza nessun pasto effettivo il conguaglio rimborsa tutti i pasti potenziali', () => {
    const riepilogo = calcolaRiepilogoRetta({
      ...base,
      pastiPotenzialiMesePrecedente: 18,
      pastiEffettiviMesePrecedente: 0,
    });
    expect(riepilogo.conguaglioPasti).toBe(-90);
  });

  it('il conguaglio pasti non diventa mai un addebito se gli effettivi superano i potenziali', () => {
    const riepilogo = calcolaRiepilogoRetta({
      ...base,
      pastiPotenzialiMesePrecedente: 18,
      pastiEffettiviMesePrecedente: 19,
    });
    expect(riepilogo.conguaglioPasti).toBe(0);
    expect(riepilogo.totale).toBe(350);
  });

  it('pre-asilo e post-asilo richiesti aggiungono il loro prezzo pieno', () => {
    const riepilogo = calcolaRiepilogoRetta({
      ...base,
      preAsiloRichiesto: true,
      prezzoPreAsilo: 30,
      postAsiloRichiesto: true,
      prezzoPostAsilo: 40,
    });
    expect(riepilogo.costoPreAsilo).toBe(30);
    expect(riepilogo.costoPostAsilo).toBe(40);
    expect(riepilogo.totale).toBe(420);
  });

  it('un prezzo pre-asilo impostato ma non richiesto non conta nel totale', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, prezzoPreAsilo: 30, preAsiloRichiesto: false });
    expect(riepilogo.costoPreAsilo).toBe(0);
    expect(riepilogo.totale).toBe(350);
  });

  it('un costo extra si somma al totale', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, costiExtra: 15.5 });
    expect(riepilogo.costiExtra).toBe(15.5);
    expect(riepilogo.totale).toBe(365.5);
  });

  it('un debito (credito/debito positivo) si somma al totale', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, creditoDebito: 20 });
    expect(riepilogo.creditoDebito).toBe(20);
    expect(riepilogo.totale).toBe(370);
  });

  it('un credito (credito/debito negativo) si sottrae dal totale', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, creditoDebito: -20 });
    expect(riepilogo.creditoDebito).toBe(-20);
    expect(riepilogo.totale).toBe(330);
  });

  it('il totale può risultare negativo se il conguaglio supera gli altri importi', () => {
    const riepilogo = calcolaRiepilogoRetta({
      prezzoMensile: 0,
      prezzoBuonoPasto: 5,
      giorniAperturaMeseCorrente: 0,
      pastiPotenzialiMesePrecedente: 10,
      pastiEffettiviMesePrecedente: 0,
      marcaDaBollo: 0,
      preAsiloRichiesto: false,
      prezzoPreAsilo: 0,
      postAsiloRichiesto: false,
      prezzoPostAsilo: 0,
      costiExtra: 0,
      creditoDebito: 0,
      gettoniPreAsilo: 0,
      gettoniPostAsilo: 0,
    });
    expect(riepilogo.totale).toBe(-50);
  });

  it('arrotonda a due decimali eventuali errori di somma in virgola mobile', () => {
    const riepilogo = calcolaRiepilogoRetta({ ...base, prezzoMensile: 0.1, costiExtra: 0.2 - 0.3 + 250 });
    expect(riepilogo.totale).toBe(350);
  });
});

describe('calcolaDifferenzaBonifico', () => {
  it('nessuna differenza se l’importo ricevuto è uguale al totale', () => {
    expect(calcolaDifferenzaBonifico(200, 200)).toBe(0);
  });

  it('positiva (debito) se ha pagato meno del dovuto', () => {
    expect(calcolaDifferenzaBonifico(200, 180)).toBe(20);
  });

  it('negativa (credito) se ha pagato più del dovuto', () => {
    expect(calcolaDifferenzaBonifico(200, 220)).toBe(-20);
  });

  it('arrotonda a due decimali eventuali errori di virgola mobile', () => {
    expect(calcolaDifferenzaBonifico(0.3, 0.1 + 0.1)).toBe(0.1);
  });
});

describe('sostituisciPlaceholder', () => {
  it('sostituisce un placeholder singolo', () => {
    expect(sostituisciPlaceholder('Ciao {{nome}}!', { nome: 'Mario' })).toBe('Ciao Mario!');
  });

  it('sostituisce più occorrenze dello stesso placeholder', () => {
    expect(sostituisciPlaceholder('{{nome}} {{nome}}', { nome: 'Mario' })).toBe('Mario Mario');
  });

  it('sostituisce più placeholder diversi', () => {
    expect(sostituisciPlaceholder('{{nome}} {{cognome}}', { nome: 'Mario', cognome: 'Rossi' })).toBe(
      'Mario Rossi'
    );
  });

  it('lascia invariato un placeholder sconosciuto', () => {
    expect(sostituisciPlaceholder('Ciao {{sconosciuto}}', { nome: 'Mario' })).toBe('Ciao {{sconosciuto}}');
  });

  it('un testo senza placeholder resta invariato', () => {
    expect(sostituisciPlaceholder('Nessun placeholder qui', {})).toBe('Nessun placeholder qui');
  });
});

describe('formattaImporto', () => {
  it('formatta un importo intero con due decimali', () => {
    expect(formattaImporto(250)).toBe('250,00');
  });

  it('formatta zero', () => {
    expect(formattaImporto(0)).toBe('0,00');
  });

  it('formatta un importo negativo', () => {
    expect(formattaImporto(-20)).toBe('-20,00');
  });

  it('arrotonda a due decimali', () => {
    expect(formattaImporto(15.999)).toBe('16,00');
  });
});

describe('corpoEmailHtmlRetta', () => {
  it('un template e valori normali restano invariati', () => {
    expect(corpoEmailHtmlRetta('Ciao {{nome}}, totale {{totale}} euro.', { nome: 'Maria', totale: '212,00' })).toBe(
      'Ciao Maria, totale 212,00 euro.'
    );
  });

  it('gli a capo diventano <br>', () => {
    expect(corpoEmailHtmlRetta('Riga 1\nRiga 2\n\nRiga 4', {})).toBe('Riga 1<br>Riga 2<br><br>Riga 4');
  });

  it('un nome con <script> viene escapato e non interpretato', () => {
    expect(corpoEmailHtmlRetta('Ciao {{nome}}', { nome: '<script>alert(1)</script>' })).toBe(
      'Ciao &lt;script&gt;alert(1)&lt;/script&gt;'
    );
  });

  it('escapa & virgolette doppie e apici nei valori', () => {
    expect(corpoEmailHtmlRetta('{{nome}}', { nome: `Rossi & "Figli" d'Oro` })).toBe(
      'Rossi &amp; &quot;Figli&quot; d&#39;Oro'
    );
  });

  it('escapa anche il markup scritto nel template (il template è solo testo)', () => {
    expect(corpoEmailHtmlRetta('<b>Ciao</b> <a href="http://x">link</a> {{nome}}', { nome: 'Maria' })).toBe(
      '&lt;b&gt;Ciao&lt;/b&gt; &lt;a href=&quot;http://x&quot;&gt;link&lt;/a&gt; Maria'
    );
  });

  it("gli a capo nei valori diventano <br> dopo l'escaping, senza lasciare markup", () => {
    expect(corpoEmailHtmlRetta('Nota: {{nota}}', { nota: 'a\n<i>b</i>' })).toBe('Nota: a<br>&lt;i&gt;b&lt;/i&gt;');
  });

  it("un segnaposto mancante resta com'è, senza errori", () => {
    expect(corpoEmailHtmlRetta('Ciao {{sconosciuto}}', { nome: 'Maria' })).toBe('Ciao {{sconosciuto}}');
  });

  it('un valore già con entità viene escapato una sola volta (nessuna doppia sostituzione dei segnaposto)', () => {
    expect(corpoEmailHtmlRetta('{{nome}}', { nome: '&lt;' })).toBe('&amp;lt;');
  });

  it('un template vuoto dà un corpo vuoto', () => {
    expect(corpoEmailHtmlRetta('', { nome: 'Maria' })).toBe('');
  });
});

// --- Quota di iscrizione: promemoria nella mail (specs/56 ISC-23..ISC-36, issue #442) ---
//
// Contratto atteso da lib/comunicazioneRetta.ts (funzioni pure, nessun I/O):
//   * TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO: il testo predefinito di ISC-23;
//   * quotaIscrizioneDaPagare({ mese, prezzoQuota, registrazioni }): boolean
//     (regola in apertura della sezione "Quota di iscrizione" di specs/56; la
//     comunicabilità del bambino la decide chi chiama);
//   * testoPromemoriaIscrizione(testo, importo, annoInizio): string (ISC-24, ISC-32);
//   * calcolaPromemoriaIscrizione({ testo, mese, prezzoQuota, registrazioni })
//     -> { incluso, importo, testo } (ISC-24, ISC-25, ISC-28, ISC-36);
//   * corpoTestoRetta(template, valori): corpo in testo semplice con le regole
//     delle righe del promemoria vuoto (ISC-26); corpoEmailHtmlRetta lo usa;
//   * testoRiepilogoIscrizioneDaPagare(n): string | null (ISC-34).
describe('TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO (ISC-23)', () => {
  it('è il testo predefinito di specs/56', () => {
    expect(TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO).toBe(
      'Promemoria iscrizione {{anno_scolastico}}: la quota di iscrizione di € {{importo_iscrizione}} (comprensiva di marca da bollo) non risulta ancora pagata. Va versata con un bonifico singolo, non cumulato con altre rette o pagamenti. Se hai già pagato, ignora questo messaggio.'
    );
  });
});

describe('quotaIscrizioneDaPagare (ISC-24, ISC-25, ISC-33, ISC-35, ISC-36)', () => {
  const registrata = (stato: string, anno = 2026) => [{ anno_inizio: anno, stato }];

  it('senza nessuna registrazione la quota applicata è da pagare', () => {
    expect(quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: 112, registrazioni: [] })).toBe(true);
  });

  it('una registrazione in_attesa (dopo un annullo) è ancora da pagare', () => {
    expect(quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: 112, registrazioni: registrata('in_attesa') })).toBe(
      true
    );
  });

  it('corretto e importo_diverso contano come pagata', () => {
    expect(quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: 112, registrazioni: registrata('corretto') })).toBe(
      false
    );
    expect(
      quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: 112, registrazioni: registrata('importo_diverso') })
    ).toBe(false);
  });

  it('con quota 0 o non impostata (null) non è mai da pagare', () => {
    expect(quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: 0, registrazioni: [] })).toBe(false);
    expect(quotaIscrizioneDaPagare({ mese: '2026-12', prezzoQuota: null, registrazioni: [] })).toBe(false);
  });

  it('a luglio e ad agosto non c\'è nessun promemoria', () => {
    expect(quotaIscrizioneDaPagare({ mese: '2027-07', prezzoQuota: 112, registrazioni: [] })).toBe(false);
    expect(quotaIscrizioneDaPagare({ mese: '2027-08', prezzoQuota: 112, registrazioni: [] })).toBe(false);
  });

  it('conta solo la registrazione dell\'anno scolastico del mese (da settembre a giugno)', () => {
    const pagata2026 = registrata('corretto', 2026);
    // Giugno 2027 è ancora l'anno 2026/2027: pagata.
    expect(quotaIscrizioneDaPagare({ mese: '2027-06', prezzoQuota: 112, registrazioni: pagata2026 })).toBe(false);
    expect(quotaIscrizioneDaPagare({ mese: '2027-01', prezzoQuota: 112, registrazioni: pagata2026 })).toBe(false);
    // Settembre 2027 apre l'anno 2027/2028: la quota torna da pagare (ISC-36).
    expect(quotaIscrizioneDaPagare({ mese: '2027-09', prezzoQuota: 112, registrazioni: pagata2026 })).toBe(true);
  });

  it('una registrazione di un altro anno non rende pagato quello del mese', () => {
    expect(
      quotaIscrizioneDaPagare({ mese: '2026-10', prezzoQuota: 112, registrazioni: registrata('corretto', 2025) })
    ).toBe(true);
  });
});

describe('testoPromemoriaIscrizione (ISC-24, ISC-32)', () => {
  it('sostituisce importo (con la virgola) e anno scolastico', () => {
    expect(
      testoPromemoriaIscrizione('Iscrizione {{anno_scolastico}}: € {{importo_iscrizione}}', 112, 2026)
    ).toBe('Iscrizione 2026/2027: € 112,00');
  });

  it('sostituisce ogni ricorrenza', () => {
    expect(testoPromemoriaIscrizione('{{importo_iscrizione}} e ancora {{importo_iscrizione}}', 99.5, 2026)).toBe(
      '99,50 e ancora 99,50'
    );
  });

  it('ogni altro segnaposto resta scritto com\'è', () => {
    expect(testoPromemoriaIscrizione('{{nome}} {{totale}} {{importo_iscrizione}}', 112, 2026)).toBe(
      '{{nome}} {{totale}} 112,00'
    );
  });

  it('il markup resta com\'è scritto (è mostrato come testo più avanti)', () => {
    expect(testoPromemoriaIscrizione('<b>{{importo_iscrizione}}</b> & <script>', 112, 2026)).toBe(
      '<b>112,00</b> & <script>'
    );
  });

  it('con il testo predefinito contiene la frase sul bonifico singolo', () => {
    const testo = testoPromemoriaIscrizione(TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO, 112, 2026);
    expect(testo).toContain('bonifico singolo, non cumulato con altre rette o pagamenti');
    expect(testo).toContain('2026/2027');
    expect(testo).toContain('€ 112,00');
    expect(testo).not.toContain('{{');
  });
});

describe('calcolaPromemoriaIscrizione (ISC-24, ISC-25, ISC-28, ISC-36)', () => {
  const testo = 'Iscrizione {{anno_scolastico}}: € {{importo_iscrizione}}';

  it('quota da pagare: incluso, con importo e testo già sostituiti', () => {
    expect(calcolaPromemoriaIscrizione({ testo, mese: '2026-12', prezzoQuota: 112, registrazioni: [] })).toEqual({
      incluso: true,
      importo: 112,
      testo: 'Iscrizione 2026/2027: € 112,00',
    });
  });

  it('quota pagata: non incluso, nessun importo, testo vuoto', () => {
    expect(
      calcolaPromemoriaIscrizione({
        testo,
        mese: '2026-12',
        prezzoQuota: 112,
        registrazioni: [{ anno_inizio: 2026, stato: 'importo_diverso' }],
      })
    ).toEqual({ incluso: false, importo: null, testo: '' });
  });

  it('quota 0, mancante, luglio e agosto: non incluso', () => {
    for (const p of [
      { mese: '2026-12', prezzoQuota: 0 },
      { mese: '2026-12', prezzoQuota: null },
      { mese: '2027-07', prezzoQuota: 112 },
      { mese: '2027-08', prezzoQuota: 112 },
    ]) {
      expect(calcolaPromemoriaIscrizione({ testo, registrazioni: [], ...p })).toEqual({
        incluso: false,
        importo: null,
        testo: '',
      });
    }
  });

  it("l'anno scolastico è quello del mese della retta (un invio di giugno 2027 parla di 2026/2027)", () => {
    expect(calcolaPromemoriaIscrizione({ testo, mese: '2027-06', prezzoQuota: 112, registrazioni: [] }).testo).toBe(
      'Iscrizione 2026/2027: € 112,00'
    );
    expect(calcolaPromemoriaIscrizione({ testo, mese: '2027-09', prezzoQuota: 112, registrazioni: [] }).testo).toBe(
      'Iscrizione 2027/2028: € 112,00'
    );
  });
});

describe('corpoTestoRetta: righe del promemoria vuoto (ISC-26) e nessuna rielaborazione (ISC-32)', () => {
  const vuoto = { promemoria_iscrizione: '' };

  it('la riga con il solo segnaposto vuoto sparisce e non restano due righe vuote di fila', () => {
    expect(corpoTestoRetta('Prima\n\n{{promemoria_iscrizione}}\n\nDopo', vuoto)).toBe('Prima\n\nDopo');
  });

  it('vale anche se la riga ha spazi attorno al segnaposto', () => {
    expect(corpoTestoRetta('Prima\n\n  {{promemoria_iscrizione}}  \n\nDopo', vuoto)).toBe('Prima\n\nDopo');
  });

  it('in una riga con altro testo il segnaposto diventa vuoto e il resto resta, senza spazi in testa o in coda', () => {
    expect(corpoTestoRetta('Nota: {{promemoria_iscrizione}}\nFine', vuoto)).toBe('Nota:\nFine');
    expect(corpoTestoRetta('{{promemoria_iscrizione}} dopo\nFine', vuoto)).toBe('dopo\nFine');
  });

  it('con il promemoria pieno le righe restano come scritte nel modello (anche due righe vuote)', () => {
    const template = 'Prima\n\n{{promemoria_iscrizione}}\n\n\nDopo';
    expect(corpoTestoRetta(template, { promemoria_iscrizione: 'Promemoria 2026/2027' })).toBe(
      'Prima\n\nPromemoria 2026/2027\n\n\nDopo'
    );
  });

  it('un altro segnaposto vuoto da solo su una riga lascia la riga (la regola vale solo per il promemoria)', () => {
    expect(corpoTestoRetta('Prima\n{{note_costi_extra}}\nDopo', { note_costi_extra: '' })).toBe('Prima\n\nDopo');
  });

  it('un valore che contiene segnaposto non viene rielaborato (un solo passaggio)', () => {
    expect(
      corpoTestoRetta('{{promemoria_iscrizione}} / {{nome}}', {
        promemoria_iscrizione: 'Ciao {{nome}} {{totale}}',
        nome: 'Anna',
        totale: '100,00',
      })
    ).toBe('Ciao {{nome}} {{totale}} / Anna');
  });

  it('senza il segnaposto nel modello il corpo non cambia', () => {
    expect(corpoTestoRetta('Ciao {{nome}}', { nome: 'Anna', promemoria_iscrizione: 'Testo' })).toBe('Ciao Anna');
  });
});

describe('corpoEmailHtmlRetta con il promemoria (ISC-26, ISC-32)', () => {
  it('il promemoria vuoto non lascia righe vuote di troppo nella mail', () => {
    expect(corpoEmailHtmlRetta('Prima\n\n{{promemoria_iscrizione}}\n\nDopo', { promemoria_iscrizione: '' })).toBe(
      'Prima<br><br>Dopo'
    );
  });

  it('il markup del promemoria è mostrato come testo', () => {
    expect(
      corpoEmailHtmlRetta('{{promemoria_iscrizione}}', { promemoria_iscrizione: '<b>x</b> <script>1</script> & {{nome}}' })
    ).toBe('&lt;b&gt;x&lt;/b&gt; &lt;script&gt;1&lt;/script&gt; &amp; {{nome}}');
  });
});

describe('testoRiepilogoIscrizioneDaPagare (ISC-34)', () => {
  it('con zero bambini non c\'è riepilogo', () => {
    expect(testoRiepilogoIscrizioneDaPagare(0)).toBeNull();
  });

  it('al singolare con un bambino', () => {
    expect(testoRiepilogoIscrizioneDaPagare(1)).toBe(
      '1 bambino con iscrizione da pagare: la mail conterrà il promemoria'
    );
  });

  it('al plurale con più bambini', () => {
    expect(testoRiepilogoIscrizioneDaPagare(3)).toBe(
      '3 bambini con iscrizione da pagare: la mail conterrà il promemoria'
    );
  });
});

describe('calcolaRiepilogoRetta non conosce la quota (ISC-27)', () => {
  it('il riepilogo non ha nessuna voce di quota e il totale è la somma delle sole voci', () => {
    const riepilogo = calcolaRiepilogoRetta({
      prezzoMensile: 100,
      prezzoBuonoPasto: 0,
      giorniAperturaMeseCorrente: 20,
      pastiPotenzialiMesePrecedente: 0,
      pastiEffettiviMesePrecedente: 0,
      marcaDaBollo: 2,
      preAsiloRichiesto: false,
      prezzoPreAsilo: 0,
      postAsiloRichiesto: false,
      prezzoPostAsilo: 0,
      costiExtra: 0,
      creditoDebito: 0,
      gettoniPreAsilo: 0,
      gettoniPostAsilo: 0,
    });
    expect(Object.keys(riepilogo).filter((k) => /quota|iscrizione/i.test(k))).toEqual([]);
    expect(riepilogo.totale).toBe(102);
  });
});
