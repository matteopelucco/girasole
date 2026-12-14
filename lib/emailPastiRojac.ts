import { escapeHtml } from '@/lib/htmlEscape';
import { sostituisciPlaceholder } from '@/lib/comunicazioneRetta';

// Modelli della mail giornaliera a Rojac e della notifica all'asilo
// (specs/61, issue #456): funzioni pure, nessun I/O. L'invio e l'anteprima
// sono altrove (specs/16, issue #457): qui solo la sostituzione dei
// segnaposto.

export const SEGNAPOSTI_GIORNALIERO = [
  '{{data}}',
  '{{pasti_bambini}}',
  '{{pasti_insegnanti}}',
  '{{totale_pasti}}',
  '{{elenco_bambini}}',
  '{{comunicato_da}}',
];

export const SEGNAPOSTI_NOTIFICA = ['{{data}}', '{{numero_pasti}}', '{{comunicato_da}}', '{{esito_mail_rojac}}'];

// `classe` (opzionale, #457): se presente l'elenco è raggruppato per classe,
// nell'ordine di prima comparsa; senza, resta l'elenco piatto di prima.
export type BambinoPasto = { nome: string; nota?: string | null; classe?: string | null };

function raggruppaPerClasse(bambini: BambinoPasto[]): { classe: string | null; bambini: BambinoPasto[] }[] {
  const gruppi: { classe: string | null; bambini: BambinoPasto[] }[] = [];
  for (const b of bambini) {
    const classe = b.classe ?? null;
    const gruppo = gruppi.find((g) => g.classe === classe);
    if (gruppo) gruppo.bambini.push(b);
    else gruppi.push({ classe, bambini: [b] });
  }
  return gruppi;
}

function voceTesto(b: BambinoPasto): string {
  return `- ${b.nome}${b.nota?.trim() ? ` (${b.nota.trim()})` : ''}`;
}

function voceHtml(b: BambinoPasto): string {
  return `<li>${escapeHtml(b.nome)}${b.nota?.trim() ? ` (${escapeHtml(b.nota.trim())})` : ''}</li>`;
}

export type EsitoMailRojac = 'inviata' | 'fallita' | 'data_passata' | 'non_configurata';

// Testo del segnaposto `{{esito_mail_rojac}}`: "inviata" solo se la mail
// è partita davvero, altrimenti "non inviata" con il motivo.
export function testoEsitoMailRojac(esito: EsitoMailRojac): string {
  switch (esito) {
    case 'inviata':
      return 'inviata';
    case 'fallita':
      return 'non inviata (invio fallito)';
    case 'data_passata':
      return 'non inviata (non prevista per una data passata)';
    case 'non_configurata':
      return "non inviata (indirizzo di Rojac non configurato)";
  }
}

// Elenco dei bambini con pasto in testo semplice, una riga per bambino
// (con la classe come titolo di gruppo, se i bambini ne hanno una).
export function elencoBambiniTesto(bambini: BambinoPasto[]): string {
  if (bambini.length === 0) return 'Nessun bambino con pasto.';
  return raggruppaPerClasse(bambini)
    .map((g) => (g.classe ? `${g.classe}:\n` : '') + g.bambini.map(voceTesto).join('\n'))
    .join('\n\n');
}

// Elenco dei bambini come unico blocco HTML: nomi, classi e note sono dati
// non fidati, quindi escapati.
export function elencoBambiniHtml(bambini: BambinoPasto[]): string {
  if (bambini.length === 0) return '<p>Nessun bambino con pasto.</p>';
  return raggruppaPerClasse(bambini)
    .map((g) => (g.classe ? `<p><strong>${escapeHtml(g.classe)}</strong></p>` : '') + `<ul>${g.bambini.map(voceHtml).join('')}</ul>`)
    .join('');
}

// Corpo HTML: il modello è testo, non markup. Un solo passaggio sui
// segnaposto: il testo fuori dai segnaposto è escapato con gli a capo come
// <br>; i segnaposto noti diventano il loro valore HTML (già escapato dal
// chiamante); un segnaposto sconosciuto resta invariato. Un valore che
// contiene `{{...}}` non diventa un segnaposto.
function corpoHtml(template: string, valoriHtml: Record<string, string>): string {
  return template
    .split(/(\{\{\w+\}\})/)
    .map((pezzo) => {
      const chiave = /^\{\{(\w+)\}\}$/.exec(pezzo)?.[1];
      if (chiave !== undefined && Object.prototype.hasOwnProperty.call(valoriHtml, chiave)) {
        return valoriHtml[chiave];
      }
      return escapeHtml(pezzo).replace(/\n/g, '<br>');
    })
    .join('');
}

export type RiepilogoGiornalieroRojac = {
  data: string; // già formattata (es. "14/12/2026")
  pastiBambini: number;
  pastiInsegnanti: number;
  bambini: BambinoPasto[];
  comunicatoDa: string;
};

// Mail giornaliera a Rojac. `testo` per l'anteprima a schermo, `html` per
// l'invio; l'oggetto resta testo semplice.
export function componiEmailGiornalieraRojac(
  template: { oggetto: string; corpo: string },
  r: RiepilogoGiornalieroRojac
): { oggetto: string; testo: string; html: string } {
  const semplici = {
    data: r.data,
    pasti_bambini: String(r.pastiBambini),
    pasti_insegnanti: String(r.pastiInsegnanti),
    totale_pasti: String(r.pastiBambini + r.pastiInsegnanti),
    comunicato_da: r.comunicatoDa,
  };
  const html = corpoHtml(template.corpo, {
    ...Object.fromEntries(Object.entries(semplici).map(([k, v]) => [k, escapeHtml(v)])),
    elenco_bambini: elencoBambiniHtml(r.bambini),
  });
  return {
    oggetto: sostituisciPlaceholder(template.oggetto, semplici),
    testo: sostituisciPlaceholder(template.corpo, { ...semplici, elenco_bambini: elencoBambiniTesto(r.bambini) }),
    html,
  };
}

export type DatiNotificaAsilo = {
  data: string; // già formattata
  numeroPasti: number;
  comunicatoDa: string;
  esito: EsitoMailRojac;
};

// Notifica all'asilo alla conferma dei pasti.
export function componiNotificaAsilo(
  template: { oggetto: string; corpo: string },
  d: DatiNotificaAsilo
): { oggetto: string; testo: string; html: string } {
  const valori = {
    data: d.data,
    numero_pasti: String(d.numeroPasti),
    comunicato_da: d.comunicatoDa,
    esito_mail_rojac: testoEsitoMailRojac(d.esito),
  };
  return {
    oggetto: sostituisciPlaceholder(template.oggetto, valori),
    testo: sostituisciPlaceholder(template.corpo, valori),
    html: corpoHtml(
      template.corpo,
      Object.fromEntries(Object.entries(valori).map(([k, v]) => [k, escapeHtml(v)]))
    ),
  };
}
