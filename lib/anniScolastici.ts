// Anno scolastico (specs/65 - anno-scolastico.md, ANN-01..05): logica pura.
// Le stesse regole sono garantite anche dal database (migration 0081): qui
// servono a proporre i valori e a spiegare il problema con parole semplici.

export type StatoAnno = 'in_preparazione' | 'attivo' | 'concluso';

export type AnnoScolastico = {
  id: string;
  nome: string;
  stato: StatoAnno;
  data_inizio: string;
  data_fine: string;
};

export type NuovoAnno = Pick<AnnoScolastico, 'nome' | 'data_inizio' | 'data_fine'>;

export const ETICHETTA_STATO_ANNO: Record<StatoAnno, string> = {
  attivo: 'Attivo',
  in_preparazione: 'In preparazione',
  concluso: 'Concluso',
};

function primoAnno(nome: string): number {
  return Number(nome.slice(0, 4));
}

// L'anno che segue quello attivo, con le date proposte (ANN-02).
export function proponiAnnoSuccessivo(attivo: Pick<AnnoScolastico, 'nome'>): NuovoAnno {
  const anno = primoAnno(attivo.nome) + 1;
  return { nome: `${anno}/${anno + 1}`, data_inizio: `${anno}-09-01`, data_fine: `${anno + 1}-06-30` };
}

// Vero per una data "YYYY-MM-DD" che esiste sul calendario.
function dataValida(data: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const istante = new Date(`${data}T12:00:00Z`);
  return !Number.isNaN(istante.getTime()) && istante.toISOString().startsWith(data);
}

function dataInCifre(data: string): string {
  return data.split('-').reverse().join('/');
}

// Messaggio del primo problema del nuovo anno (ANN-03), oppure null.
export function validaNuovoAnno(nuovo: NuovoAnno, anni: readonly AnnoScolastico[]): string | null {
  const { nome, data_inizio, data_fine } = nuovo;
  if (!nome || !data_inizio || !data_fine) {
    return 'Compila anno scolastico, data di inizio e data di fine.';
  }
  const parti = /^(\d{4})\/(\d{4})$/.exec(nome);
  if (!parti || Number(parti[2]) !== Number(parti[1]) + 1) {
    return 'Scrivi l\'anno come "2027/2028", con due anni consecutivi.';
  }
  if (anni.some((anno) => anno.nome === nome)) return `L'anno scolastico ${nome} esiste già.`;

  const inPreparazione = anni.find((anno) => anno.stato === 'in_preparazione');
  if (inPreparazione) {
    return `C'è già un anno in preparazione (${inPreparazione.nome}): se ne può preparare uno solo alla volta.`;
  }
  const attivo = anni.find((anno) => anno.stato === 'attivo');
  if (!attivo) return "Non c'è un anno attivo: non si può preparare il successivo.";
  const atteso = proponiAnnoSuccessivo(attivo).nome;
  if (nome !== atteso) return `Si può preparare solo il ${atteso}, l'anno che segue quello attivo.`;

  if (!dataValida(data_inizio) || !dataValida(data_fine)) return 'Inserisci due date valide.';
  if (data_fine <= data_inizio) return 'La data di fine deve essere successiva alla data di inizio.';
  if (data_inizio <= attivo.data_fine) {
    return `La data di inizio deve essere dopo la fine dell'anno attivo (${dataInCifre(attivo.data_fine)}).`;
  }
  return null;
}

// L'anno scelto nell'indirizzo; senza scelta, o con un id sconosciuto, quello
// attivo (ANN-04).
export function annoDaMostrare(
  anni: readonly AnnoScolastico[],
  idRichiesto: string | string[] | undefined
): AnnoScolastico | null {
  return anni.find((anno) => anno.id === idRichiesto) ?? anni.find((anno) => anno.stato === 'attivo') ?? null;
}

// Nome di una sezione, con l'anno accanto se non è quello attivo: lo stesso
// nome può esistere in anni diversi (ANN-05).
export function etichettaSezione(
  sezione: { nome: string; anno_scolastico_id: string },
  anni: readonly Pick<AnnoScolastico, 'id' | 'nome' | 'stato'>[]
): string {
  const anno = anni.find((a) => a.id === sezione.anno_scolastico_id);
  return !anno || anno.stato === 'attivo' ? sezione.nome : `${sezione.nome} (${anno.nome})`;
}

// Sezioni che si possono scegliere per un bambino, una maestra o un'assistente:
// quelle dell'anno attivo, più quella che il bambino ha già (così la sua scheda
// si salva senza spostarlo).
export function sezioniAssegnabili<S extends { id: string; anno_scolastico_id: string }>(
  sezioni: readonly S[],
  idAnnoAttivo: string | undefined,
  idSezioneAttuale: string | null
): S[] {
  return sezioni.filter((s) => s.anno_scolastico_id === idAnnoAttivo || s.id === idSezioneAttuale);
}
