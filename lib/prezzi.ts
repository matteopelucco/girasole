import { giorniInRange, isWeekend, mesePrecedente, primoGiornoMese, ultimoGiornoMese } from './date';
import { isGiornoChiuso, type GiornoChiusura } from './calendarioScolastico';

// Prezzi predefiniti dell'asilo e importi in euro (specs/62 sezione "Prezzi",
// specs/55 "Costi", issue #396). Logica pura, nessun I/O.
//
// SOLDI: gli importi si leggono dal testo senza mai passare da `Number()` o
// da `parseFloat()`: il testo viene letto con una regola precisa
// (cifre, separatore decimale, al massimo due decimali) e convertito in
// CENTESIMI interi esatti. Ciò che non rispetta la regola è rifiutato: mai
// arrotondato, mai trasformato in 0.

export const MESSAGGIO_IMPORTO_NON_VALIDO = 'Inserisci un importo tra 0 e 9999,99 con al massimo due decimali';

export type RisultatoImporto = { ok: true; centesimi: number; valore: number } | { ok: false; errore: string };

// Da 1 a 4 cifre intere (max 9999), poi, facoltativo, "," o "." seguito da 1 o 2
// cifre. Niente segni, niente migliaia, niente esponenti, niente simboli.
const FORMATO_IMPORTO = /^([0-9]{1,4})(?:[.,]([0-9]{1,2}))?$/;

const NON_VALIDO: RisultatoImporto = { ok: false, errore: MESSAGGIO_IMPORTO_NON_VALIDO };

const MAX_CENTESIMI = 999999;

// Importo obbligatorio (sezione "Prezzi"): il vuoto è rifiutato.
export function parseImporto(testo: string): RisultatoImporto {
  const corrispondenza = FORMATO_IMPORTO.exec(testo.trim());
  if (!corrispondenza) return NON_VALIDO;
  const euro = Number(corrispondenza[1]);
  const decimali = (corrispondenza[2] ?? '').padEnd(2, '0');
  const centesimi = euro * 100 + Number(decimali);
  if (!Number.isInteger(centesimi) || centesimi < 0 || centesimi > MAX_CENTESIMI) return NON_VALIDO;
  return { ok: true, centesimi, valore: centesimi / 100 };
}

// Importo facoltativo (scheda Costi, COS-05): il vuoto vale 0 ("nessun importo
// previsto"); qualunque altra cosa non valida è comunque rifiutata.
export function parseImportoOpzionale(testo: string): RisultatoImporto {
  if (testo.trim() === '') return { ok: true, centesimi: 0, valore: 0 };
  return parseImporto(testo);
}

// Due decimali con la virgola, senza migliaia e senza "€" (es. 160 -> "160,00").
// Si lavora sui centesimi interi, non sul testo di un numero in virgola mobile.
export function formattaImporto(valore: number): string {
  const centesimi = Math.round(valore * 100);
  const euro = Math.trunc(centesimi / 100);
  const resto = String(Math.abs(centesimi % 100)).padStart(2, '0');
  return `${euro},${resto}`;
}

export type TipoSezione = 'materna' | 'primavera';

export const ETICHETTA_TIPO_SEZIONE: Record<TipoSezione, string> = {
  materna: 'Materna',
  primavera: 'Primavera',
};

// Il valore di un campo "Tipo": '' = "Nessuno" (nessun tipo). Qualunque altro
// testo che non sia un tipo noto non è valido.
export function leggiTipoSezione(
  testo: unknown
): { ok: true; tipo: TipoSezione | null } | { ok: false } {
  if (testo === null || testo === undefined || testo === '') return { ok: true, tipo: null };
  if (testo === 'materna' || testo === 'primavera') return { ok: true, tipo: testo };
  return { ok: false };
}

// Retta mensile predefinita secondo il tipo della sezione; null se manca il tipo
// (nessuna retta predefinita: mai 0).
export function rettaPerTipo(
  tipo: TipoSezione | null | undefined,
  prezzi: { rettaMaterna: number; rettaPrimavera: number }
): number | null {
  if (tipo === 'materna') return prezzi.rettaMaterna;
  if (tipo === 'primavera') return prezzi.rettaPrimavera;
  return null;
}

// I campi della sezione "Prezzi" (specs/62): nome della colonna nel database,
// etichetta nel form. Fonte unica per form, azione e lettura.
export const CAMPI_PREZZI = [
  { colonna: 'retta_materna', etichetta: 'Retta Materna (€)' },
  { colonna: 'retta_primavera', etichetta: 'Retta Primavera (€)' },
  { colonna: 'buono_pasto', etichetta: 'Buono pasto (€)' },
  { colonna: 'marca_da_bollo', etichetta: 'Marca da bollo (€)' },
  { colonna: 'abbonamento_pre_asilo', etichetta: 'Abbonamento pre-asilo (€)' },
  { colonna: 'abbonamento_post_asilo', etichetta: 'Abbonamento post-asilo (€)' },
  { colonna: 'gettone_pre_asilo', etichetta: 'Gettone pre-asilo (€)' },
  { colonna: 'gettone_post_asilo', etichetta: 'Gettone post-asilo (€)' },
  { colonna: 'quota_iscrizione', etichetta: 'Quota di iscrizione (€)' },
] as const;

export type ColonnaPrezzo = (typeof CAMPI_PREZZI)[number]['colonna'];

// Prezzi in euro, come nelle colonne del database.
export type Prezzi = Record<ColonnaPrezzo, number>;

export const MESSAGGIO_CONCORRENZA = 'I prezzi sono stati modificati da un altro utente: ricarica la pagina e riprova';

// Nome leggibile del prezzo, senza il simbolo dell'euro (es. "Retta Materna").
export function nomePrezzo(colonna: ColonnaPrezzo): string {
  const campo = CAMPI_PREZZI.find((c) => c.colonna === colonna);
  return (campo?.etichetta ?? colonna).replace(/\s*\(€\)\s*$/, '');
}

export type EsitoPrezziESezioni = {
  prezziMancanti: ColonnaPrezzo[];
  sezioniSenzaTipo: { id: string; nome: string }[];
  daSistemare: boolean;
};

// Allarme "Prezzi o tipi di sezione da completare" (specs/07, issue #397).
// Un prezzo nullo o assente (o la riga intera assente) è mancante; 0 è un
// valore valido. Una sezione attiva senza un tipo valido è senza tipo; le
// sezioni non attive si ignorano. Logica pura.
export function valutaPrezziESezioni(
  prezzi: Partial<Record<ColonnaPrezzo, number | null | undefined>> | null | undefined,
  sezioni: { id: string; nome: string; tipo?: string | null; attiva?: boolean }[]
): EsitoPrezziESezioni {
  const prezziMancanti = CAMPI_PREZZI.map((c) => c.colonna).filter(
    (colonna) => prezzi?.[colonna] === null || prezzi?.[colonna] === undefined
  );
  const sezioniSenzaTipo = sezioni
    .filter((s) => s.attiva !== false && s.tipo !== 'materna' && s.tipo !== 'primavera')
    .map(({ id, nome }) => ({ id, nome }));
  return { prezziMancanti, sezioniSenzaTipo, daSistemare: prezziMancanti.length > 0 || sezioniSenzaTipo.length > 0 };
}

// --- Copertura del pre/post-asilo (specs/13, GET-01..GET-12, issue #399) -----

export type VocePrePost = 'pre' | 'post';

export type StatoGettone = 'coperto' | 'da_addebitare';

// Il pre/post-asilo di una voce è "coperto" dall'abbonamento? Se la retta del
// mese è già inviata conta cosa fu addebitato in quella retta (costo > 0); in
// caso contrario il flag attuale di `costi_bambini`. Pre e post sono separati.
// Stessa regola della funzione SQL `copertura_pre_post_asilo` (migration 0070).
export function copertoDaAbbonamento(args: {
  voce: VocePrePost;
  flagAttuale: boolean;
  rettaDelMese: { costoPreAsilo: number; costoPostAsilo: number } | null;
}): boolean {
  if (!args.rettaDelMese) return args.flagAttuale;
  const costo = args.voce === 'pre' ? args.rettaDelMese.costoPreAsilo : args.rettaDelMese.costoPostAsilo;
  return costo > 0;
}

export function statoGettone(coperto: boolean): StatoGettone {
  return coperto ? 'coperto' : 'da_addebitare';
}

// Avviso "il gettone non entrerà più in retta" (GET-12): voce attiva, non
// coperta, e retta del mese successivo già inviata.
export function gettoneFuoriRetta(args: {
  attivo: boolean;
  coperto: boolean;
  rettaSuccessivaInviata: boolean;
}): boolean {
  return args.attivo && !args.coperto && args.rettaSuccessivaInviata;
}

// --- Gettoni del mese precedente nella retta (specs/56 RET-01..RET-05, #400) --

export type GettoniVoce = { numero: number; importo: number };

// Gettoni da addebitare nella retta del mese `meseCorrente`: per ogni voce
// (pre, post) i giorni del mese PRECEDENTE con presenza in quella voce, esclusi
// weekend, giorni di chiusura e giorni coperti dall'abbonamento
// (`copertoDaAbbonamento`), per il prezzo del gettone della voce. Il numero
// non cambia mai in base al mese corrente; se però la voce ha l'abbonamento
// nel mese della retta (flag attuale di `costi_bambini`), l'importo vale 0 e il
// numero resta indicato (RET-13). Senza riga costi: 0 e 0. Logica pura, nessun I/O.
export function gettoniMesePrecedente(args: {
  meseCorrente: string;
  presenze: { data: string; preAsilo: boolean; postAsilo: boolean }[];
  chiusure: GiornoChiusura[];
  costi: {
    preAsiloRichiesto: boolean;
    postAsiloRichiesto: boolean;
    gettonePreAsilo: number;
    gettonePostAsilo: number;
  } | null;
  rettaMesePrecedente: { costoPreAsilo: number; costoPostAsilo: number } | null;
}): { pre: GettoniVoce; post: GettoniVoce } {
  const zero = (): GettoniVoce => ({ numero: 0, importo: 0 });
  if (!args.costi) return { pre: zero(), post: zero() };
  const { costi } = args;
  const mese = mesePrecedente(args.meseCorrente);
  const primo = primoGiornoMese(mese);
  const ultimo = ultimoGiornoMese(mese);
  const giorniValidi = args.presenze.filter(
    (p) => p.data >= primo && p.data <= ultimo && !isWeekend(p.data) && !isGiornoChiuso(p.data, args.chiusure)
  );
  const voce = (nome: VocePrePost, flagAttuale: boolean, prezzo: number): GettoniVoce => {
    if (copertoDaAbbonamento({ voce: nome, flagAttuale, rettaDelMese: args.rettaMesePrecedente })) return zero();
    const numero = giorniValidi.filter((p) => (nome === 'pre' ? p.preAsilo : p.postAsilo)).length;
    // RET-13: con l'abbonamento del mese corrente il gettone non si addebita.
    if (flagAttuale) return { numero, importo: 0 };
    return { numero, importo: Math.round(numero * prezzo * 100) / 100 };
  };
  return {
    pre: voce('pre', costi.preAsiloRichiesto, costi.gettonePreAsilo),
    post: voce('post', costi.postAsiloRichiesto, costi.gettonePostAsilo),
  };
}

// --- Avvisi sui gettoni (issue #414: RET-19..RET-21, COS-13, PRZ-11) --------
//
// Sono avvisi, mai errori: non bloccano nessun salvataggio né invio.

// Prezzo dell'abbonamento con cui confrontare i gettoni (RET-21): quello della
// scheda del bambino se maggiore di 0, altrimenti quello di «Prezzi», altrimenti 0.
export function prezzoAbbonamentoDiRiferimento(
  scheda: number | null | undefined,
  prezzi: number | null | undefined
): number {
  if (typeof scheda === 'number' && scheda > 0) return scheda;
  if (typeof prezzi === 'number' && prezzi > 0) return prezzi;
  return 0;
}

// Confronto stretto in centesimi interi, per non dipendere dai decimali binari.
function centesimiDi(valore: number): number {
  return Math.round(valore * 100);
}

// Avviso B (tabella «Rette», RET-19/RET-20): l'importo dei gettoni del mese è
// strettamente maggiore dell'abbonamento di riferimento. Nessun avviso se
// l'importo è 0, se l'abbonamento è attivo nel mese o se il riferimento è 0.
export function avvisoGettoniSuperanoAbbonamento(args: {
  importoGettoni: number;
  abbonamentoAttivo: boolean;
  prezzoAbbonamentoScheda: number | null | undefined;
  prezzoAbbonamentoPrezzi: number | null | undefined;
}): boolean {
  if (args.abbonamentoAttivo || !(args.importoGettoni > 0)) return false;
  const riferimento = prezzoAbbonamentoDiRiferimento(args.prezzoAbbonamentoScheda, args.prezzoAbbonamentoPrezzi);
  if (riferimento <= 0) return false;
  return centesimiDi(args.importoGettoni) > centesimiDi(riferimento);
}

// Avviso A (scheda del bambino e «Prezzi», COS-13/PRZ-11): il prezzo di un
// gettone è strettamente maggiore di quello dell'abbonamento della stessa voce.
export function avvisoGettoneSuperaAbbonamento(args: { prezzoGettone: number; prezzoAbbonamento: number }): boolean {
  return centesimiDi(args.prezzoGettone) > centesimiDi(args.prezzoAbbonamento);
}

export const TESTO_AVVISO_GETTONE: Record<VocePrePost, string> = {
  pre: "Il gettone costa più dell'abbonamento pre-asilo",
  post: "Il gettone costa più dell'abbonamento post-asilo",
};

export const TESTO_AVVISO_GETTONI: Record<VocePrePost, string> = {
  pre: "Gettoni oltre il prezzo dell'abbonamento pre-asilo",
  post: "Gettoni oltre il prezzo dell'abbonamento post-asilo",
};
