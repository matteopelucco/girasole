import { giorniInRange, primoGiornoMese, ultimoGiornoMese } from './date';
import { isGiornoChiuso, type GiornoChiusura } from './calendarioScolastico';
import { escapeHtml } from './htmlEscape';
import { annoScolasticoDelMese, etichettaAnnoScolastico } from './pagamentiBambino';

// Mese da mostrare/rivedere in "Rette" (specs/56, scenario "navigare a
// un mese passato per rivedere le comunicazioni inviate"): quello
// richiesto (query string `?mese=`) se è un formato "YYYY-MM" valido e
// non è nel futuro rispetto al mese corrente; altrimenti il mese
// corrente. Mai un mese futuro — stesso vincolo assoluto già applicato
// alle settimane di "Ore di lavoro" (specs/18,
// `lib/oreLavoro.ts:settimanaOreLavoroRichiesta`), stesso motivo:
// l'invio/annullamento di una comunicazione resta possibile solo per il
// mese corrente (specs/56, "Fuori scope"), quindi non ha senso poter
// nemmeno navigare oltre. Funzione pura, nessun I/O.
export function meseRettaRichiesto(richiesta: string | undefined, meseCorrente: string): string {
  if (!richiesta || !/^\d{4}-\d{2}$/.test(richiesta)) return meseCorrente;
  if (richiesta > meseCorrente) return meseCorrente;
  return richiesta;
}

// Giorni di apertura di un mese (specs/56 - comunicazione-retta-mensile.md):
// i giorni che non sono weekend e non ricadono in un giorno di chiusura
// registrato (stessa regola di lib/calendarioScolastico.ts,
// isGiornoChiuso) — usato per proiettare il costo pasti del mese
// corrente, che non è ancora trascorso. `mese` in formato "YYYY-MM"
// (stessa convenzione di lib/date.ts). Funzione pura, nessun I/O.
export function giorniAperturaMese(mese: string, chiusure: GiornoChiusura[]): number {
  const giorni = giorniInRange(primoGiornoMese(mese), ultimoGiornoMese(mese));
  return giorni.filter((data) => !isGiornoChiuso(data, chiusure)).length;
}

export type ParametriRiepilogoRetta = {
  prezzoMensile: number;
  prezzoBuonoPasto: number;
  giorniAperturaMeseCorrente: number;
  // Pasti potenziali (giorni di apertura, pagati in anticipo) ed
  // effettivi (pasti segnati "sì") del mese precedente: la loro
  // differenza è il conguaglio pasti.
  pastiPotenzialiMesePrecedente: number;
  pastiEffettiviMesePrecedente: number;
  marcaDaBollo: number;
  preAsiloRichiesto: boolean;
  prezzoPreAsilo: number;
  postAsiloRichiesto: boolean;
  prezzoPostAsilo: number;
  costiExtra: number;
  // Credito/debito "da conteggiare" questo mese (specs/58): negativo se
  // credito, positivo se debito, 0 se il bambino non ne ha nessuno in
  // attesa per questo mese.
  creditoDebito: number;
  // Gettoni pre/post-asilo del mese precedente (importi in euro, #400).
  gettoniPreAsilo: number;
  gettoniPostAsilo: number;
};

export type RiepilogoRetta = {
  rettaMensile: number;
  costoPasti: number;
  conguaglioPasti: number;
  marcaDaBollo: number;
  costoPreAsilo: number;
  costoPostAsilo: number;
  costiExtra: number;
  creditoDebito: number;
  gettoniPreAsilo: number;
  gettoniPostAsilo: number;
  totale: number;
};

// Il `+ 0` finale normalizza un eventuale -0 (es. 0 pasti non
// consumati per un conguaglio pasti) a 0: stesso valore numerico, ma -0 !== 0 per
// Object.is/toEqual e comparirebbe come "-0,00" se mai renderizzato.
export function arrotonda(valore: number): number {
  return Math.round(valore * 100) / 100 + 0;
}

// Il riepilogo economico di un bambino per la comunicazione del mese
// corrente (specs/56): costo pasti proiettato sui giorni di apertura
// (il mese non è ancora trascorso), conguaglio pasti negativo pari ai
// pasti potenziali meno gli effettivi del mese precedente (già
// trascorso, dati reali; mai un addebito: al minimo zero), pre-asilo/post-asilo al prezzo pieno solo se richiesti,
// credito/debito "da conteggiare" questo mese (specs/58). Funzione
// pura, nessun I/O.
export function calcolaRiepilogoRetta(parametri: ParametriRiepilogoRetta): RiepilogoRetta {
  const costoPasti = arrotonda(parametri.giorniAperturaMeseCorrente * parametri.prezzoBuonoPasto);
  const pastiNonConsumati = Math.max(0, parametri.pastiPotenzialiMesePrecedente - parametri.pastiEffettiviMesePrecedente);
  const conguaglioPasti = arrotonda(-pastiNonConsumati * parametri.prezzoBuonoPasto);
  const costoPreAsilo = parametri.preAsiloRichiesto ? parametri.prezzoPreAsilo : 0;
  const costoPostAsilo = parametri.postAsiloRichiesto ? parametri.prezzoPostAsilo : 0;
  const creditoDebito = arrotonda(parametri.creditoDebito);
  const gettoniPreAsilo = arrotonda(parametri.gettoniPreAsilo);
  const gettoniPostAsilo = arrotonda(parametri.gettoniPostAsilo);
  const totale = arrotonda(
    parametri.prezzoMensile +
      costoPasti +
      conguaglioPasti +
      parametri.marcaDaBollo +
      costoPreAsilo +
      costoPostAsilo +
      parametri.costiExtra +
      creditoDebito +
      gettoniPreAsilo +
      gettoniPostAsilo
  );

  return {
    rettaMensile: parametri.prezzoMensile,
    costoPasti,
    conguaglioPasti,
    marcaDaBollo: parametri.marcaDaBollo,
    costoPreAsilo,
    costoPostAsilo,
    costiExtra: parametri.costiExtra,
    creditoDebito,
    gettoniPreAsilo,
    gettoniPostAsilo,
    totale,
  };
}

// Pasti non usufruiti nel mese precedente (RET-14): potenziali meno
// effettivi, mai negativo. Funzione pura.
export function pastiNonUsufruiti(potenziali: number, effettivi: number): number {
  return Math.max(0, potenziali - effettivi);
}

// Importo scritto in un campo della riga di «Rette» (RET-16): vuoto, non
// valido o negativo vale 0; arrotondato al centesimo. Le stesse regole del
// server, che usa questa funzione per leggere il modulo. Funzione pura.
export function importoDaCampoRetta(testo: string): number {
  const numero = Number(testo);
  return Number.isFinite(numero) && numero >= 0 ? Math.round(numero * 100) / 100 : 0;
}

// Riepilogo della riga mentre si scrivono gettoni e costi extra (RET-17):
// gli importi fissi arrivano dalla pagina, i tre campi sono il testo scritto.
// Passa da `calcolaRiepilogoRetta`, la stessa funzione del server. Funzione pura.
export function riepilogoRigaRetta(
  fissi: Omit<ParametriRiepilogoRetta, 'gettoniPreAsilo' | 'gettoniPostAsilo' | 'costiExtra'>,
  campi: { gettoniPreAsilo: string; gettoniPostAsilo: string; costiExtra: string }
): RiepilogoRetta {
  return calcolaRiepilogoRetta({
    ...fissi,
    gettoniPreAsilo: importoDaCampoRetta(campi.gettoniPreAsilo),
    gettoniPostAsilo: importoDaCampoRetta(campi.gettoniPostAsilo),
    costiExtra: importoDaCampoRetta(campi.costiExtra),
  });
}

// La differenza tra il totale comunicato e l'importo realmente
// ricevuto via bonifico (specs/59): positiva se la famiglia ha pagato
// meno del dovuto (diventerà un debito sulla prossima retta), negativa
// se ha pagato di più (diventerà un credito) — stessa convenzione di
// segno di `creditoDebito` sopra. Funzione pura, nessun I/O.
export function calcolaDifferenzaBonifico(totaleComunicato: number, importoRicevuto: number): number {
  return arrotonda(totaleComunicato - importoRicevuto);
}

// Sostituisce i placeholder "{{chiave}}" nel template della mail
// (specs/56) con i valori corrispondenti; un placeholder sconosciuto o
// scritto in modo errato resta invariato (nessun errore bloccante).
// Funzione pura, nessun I/O.
export function sostituisciPlaceholder(testo: string, valori: Record<string, string>): string {
  return testo.replace(/\{\{(\w+)\}\}/g, (corrispondenza, chiave: string) =>
    Object.prototype.hasOwnProperty.call(valori, chiave) ? valori[chiave] : corrispondenza
  );
}

// Corpo della mail in testo semplice (specs/56 ISC-26, ISC-32): sostituisce i
// segnaposto in un solo passaggio (un valore che contiene `{{...}}` non diventa
// un segnaposto). Regola delle righe del promemoria della quota: se
// `promemoria_iscrizione` è vuoto, la riga che contiene solo il segnaposto
// sparisce (e con lei una delle due righe vuote che la circondavano); in una
// riga con altro testo il segnaposto diventa vuoto e la riga perde gli spazi in
// testa e in coda. Con il promemoria pieno, e per ogni altro segnaposto, le
// righe restano com'erano nel modello. Funzione pura, nessun I/O.
export function corpoTestoRetta(template: string, valori: Record<string, string>): string {
  if (valori.promemoria_iscrizione !== '' || !template.includes(SEGNAPOSTO_PROMEMORIA)) {
    return sostituisciPlaceholder(template, valori);
  }
  const righe: string[] = [];
  let saltaVuota = false;
  for (const riga of template.split('\n')) {
    if (riga.trim() === SEGNAPOSTO_PROMEMORIA) {
      // Se la riga sparita era preceduta da una riga vuota (o è la prima), la
      // riga vuota che la segue non serve più.
      saltaVuota = righe.length === 0 || righe[righe.length - 1].trim() === '';
      continue;
    }
    if (saltaVuota && riga.trim() === '') {
      saltaVuota = false;
      continue;
    }
    saltaVuota = false;
    righe.push(
      riga.includes(SEGNAPOSTO_PROMEMORIA)
        ? sostituisciPlaceholder(riga, valori).trim()
        : sostituisciPlaceholder(riga, valori)
    );
  }
  return righe.join('\n');
}

// Corpo HTML della mail (specs/56, "il markup nel template o nei dati è
// mostrato come testo"): il template è solo testo, non HTML. Costruisce il
// corpo in testo semplice (`corpoTestoRetta`), escapa l'INTERO risultato
// (template e valori, es. il nome di un bambino: dati non fidati) una sola
// volta e solo dopo trasforma gli a capo in <br>, così gli unici tag nel corpo
// sono quelli aggiunti qui. Escapare dopo la sostituzione equivale a escapare
// template e valori separatamente: i segnaposto `{{chiave}}` non contengono
// caratteri speciali HTML. L'oggetto della mail NON passa di qui: è testo
// semplice (campo `subject` di Resend), non HTML. Funzione pura, nessun I/O.
export function corpoEmailHtmlRetta(template: string, valori: Record<string, string>): string {
  return escapeHtml(corpoTestoRetta(template, valori)).replace(/\n/g, '<br>');
}

// Formattazione euro condivisa tra la tabella di revisione (UI) e i
// placeholder della mail (specs/56), per non avere due formati diversi
// per lo stesso numero.
export function formattaImporto(valore: number): string {
  return arrotonda(valore).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// --- Quota di iscrizione: promemoria nella mail (specs/56 ISC-23..ISC-36, #442) ---

const SEGNAPOSTO_PROMEMORIA = '{{promemoria_iscrizione}}';

// Testo predefinito del promemoria (ISC-23): lo stesso della migration 0078.
// Il testo vero si modifica in "Modello email".
export const TESTO_PROMEMORIA_ISCRIZIONE_PREDEFINITO =
  'Promemoria iscrizione {{anno_scolastico}}: la quota di iscrizione di € {{importo_iscrizione}} (comprensiva di marca da bollo) non risulta ancora pagata. Va versata con un bonifico singolo, non cumulato con altre rette o pagamenti. Se hai già pagato, ignora questo messaggio.';

export type RegistrazioneQuota = { anno_inizio: number; stato: string };

// La quota di iscrizione del bambino è "da pagare" nel mese della retta
// (specs/56, apertura della sezione): la quota è applicata (prezzo > 0; 0 o
// mancante = nessuna), il mese non è luglio né agosto (nessuna retta) e
// l'anno scolastico del mese non ha una registrazione pagata (corretta o con
// importo diverso; nessuna riga o in attesa = da pagare). Se il bambino è
// comunicabile lo decide chi chiama. Funzione pura, nessun I/O.
export function quotaIscrizioneDaPagare(parametri: {
  mese: string;
  prezzoQuota: number | null;
  registrazioni: RegistrazioneQuota[];
}): boolean {
  const { mese, prezzoQuota, registrazioni } = parametri;
  if (prezzoQuota === null || !(prezzoQuota > 0)) return false;
  const numeroMese = Number(mese.slice(5, 7));
  if (numeroMese === 7 || numeroMese === 8) return false;
  const anno = annoScolasticoDelMese(mese);
  return !registrazioni.some(
    (r) => r.anno_inizio === anno && (r.stato === 'corretto' || r.stato === 'importo_diverso')
  );
}

// Testo del promemoria con i soli segnaposto `{{importo_iscrizione}}` (con la
// virgola, es. "112,00") e `{{anno_scolastico}}` (es. "2026/2027"); ogni altro
// segnaposto resta scritto com'è (ISC-32). Funzione pura.
export function testoPromemoriaIscrizione(testo: string, importo: number, annoInizio: number): string {
  return sostituisciPlaceholder(testo, {
    importo_iscrizione: formattaImporto(importo),
    anno_scolastico: etichettaAnnoScolastico(annoInizio),
  });
}

export type PromemoriaIscrizione = { incluso: boolean; importo: number | null; testo: string };

// Cosa va nella mail e nel log (ISC-24, ISC-25, ISC-28): incluso, importo
// comunicato e testo già sostituito, oppure non incluso, nessun importo e
// testo vuoto. Funzione pura, nessun I/O.
export function calcolaPromemoriaIscrizione(parametri: {
  testo: string;
  mese: string;
  prezzoQuota: number | null;
  registrazioni: RegistrazioneQuota[];
}): PromemoriaIscrizione {
  if (parametri.prezzoQuota === null || !quotaIscrizioneDaPagare(parametri)) {
    return { incluso: false, importo: null, testo: '' };
  }
  return {
    incluso: true,
    importo: parametri.prezzoQuota,
    testo: testoPromemoriaIscrizione(parametri.testo, parametri.prezzoQuota, annoScolasticoDelMese(parametri.mese)),
  };
}

// Riepilogo sopra la tabella "Rette" (ISC-34, #443); nessun testo con zero.
export function testoRiepilogoIscrizioneDaPagare(numero: number): string | null {
  if (numero <= 0) return null;
  const bambini = numero === 1 ? '1 bambino' : `${numero} bambini`;
  return `${bambini} con iscrizione da pagare: la mail conterrà il promemoria`;
}
