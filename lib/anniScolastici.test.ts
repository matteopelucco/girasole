import { describe, expect, it } from 'vitest';
import {
  annoDaMostrare,
  proponiAnnoSuccessivo,
  etichettaSezione,
  sezioniAssegnabili,
  validaNuovoAnno,
  type AnnoScolastico,
} from './anniScolastici';

const attivo: AnnoScolastico = {
  id: 'a',
  nome: '2026/2027',
  stato: 'attivo',
  data_inizio: '2026-09-01',
  data_fine: '2027-06-30',
};
const concluso: AnnoScolastico = {
  id: 'c',
  nome: '2001/2002',
  stato: 'concluso',
  data_inizio: '2001-09-01',
  data_fine: '2002-06-30',
};
const preparazione: AnnoScolastico = {
  id: 'p',
  nome: '2027/2028',
  stato: 'in_preparazione',
  data_inizio: '2027-09-01',
  data_fine: '2028-06-30',
};
const proposto = { nome: '2027/2028', data_inizio: '2027-09-01', data_fine: '2028-06-30' };

describe('proponiAnnoSuccessivo', () => {
  it("propone l'anno che segue, dal 1 settembre al 30 giugno", () => {
    expect(proponiAnnoSuccessivo(attivo)).toEqual(proposto);
  });
});

describe('validaNuovoAnno', () => {
  const anni = [concluso, attivo];

  it('accetta la proposta, anche con date cambiate', () => {
    expect(validaNuovoAnno(proposto, anni)).toBeNull();
    expect(validaNuovoAnno({ ...proposto, data_inizio: '2027-09-06', data_fine: '2028-06-23' }, anni)).toBeNull();
  });

  it('chiede tutti i campi', () => {
    for (const campo of ['nome', 'data_inizio', 'data_fine'] as const) {
      expect(validaNuovoAnno({ ...proposto, [campo]: '' }, anni)).toMatch(/Compila/);
    }
  });

  it('rifiuta un nome che non sia di due anni consecutivi', () => {
    for (const nome of ['2027', '2027-2028', '2027/2029', 'E2E 123']) {
      expect(validaNuovoAnno({ ...proposto, nome }, anni)).toMatch(/consecutivi/);
    }
  });

  it('rifiuta un anno già esistente, anche concluso', () => {
    expect(validaNuovoAnno({ ...proposto, nome: '2026/2027' }, anni)).toMatch(/esiste già/);
    expect(validaNuovoAnno({ ...proposto, nome: '2001/2002' }, anni)).toMatch(/esiste già/);
  });

  it('rifiuta un secondo anno in preparazione', () => {
    const nuovo = { nome: '2028/2029', data_inizio: '2028-09-01', data_fine: '2029-06-30' };
    expect(validaNuovoAnno(nuovo, [...anni, preparazione])).toMatch(/in preparazione/);
  });

  it('rifiuta un anno che non segue quello attivo', () => {
    const nuovo = { nome: '2028/2029', data_inizio: '2028-09-01', data_fine: '2029-06-30' };
    expect(validaNuovoAnno(nuovo, anni)).toMatch(/segue/);
  });

  it('rifiuta date che non esistono', () => {
    expect(validaNuovoAnno({ ...proposto, data_inizio: '2027-02-30' }, anni)).toMatch(/date valide/);
    expect(validaNuovoAnno({ ...proposto, data_fine: 'domani' }, anni)).toMatch(/date valide/);
  });

  it("rifiuta la fine prima o uguale all'inizio", () => {
    for (const data_fine of ['2027-08-31', '2027-09-01']) {
      expect(validaNuovoAnno({ ...proposto, data_fine }, anni)).toMatch(/fine .* inizio/);
    }
  });

  it("rifiuta un inizio che non sia dopo la fine dell'anno attivo", () => {
    expect(validaNuovoAnno({ ...proposto, data_inizio: '2027-06-30' }, anni)).toMatch(/30\/06\/2027/);
  });

  it('senza un anno attivo non si prepara nulla', () => {
    expect(validaNuovoAnno(proposto, [concluso])).toMatch(/attivo/);
  });
});

describe('annoDaMostrare', () => {
  const anni = [concluso, attivo, preparazione];

  it("mostra l'anno richiesto", () => {
    expect(annoDaMostrare(anni, 'p')).toBe(preparazione);
    expect(annoDaMostrare(anni, 'c')).toBe(concluso);
  });

  it("senza richiesta, o con un id non valido, mostra l'anno attivo", () => {
    for (const richiesto of [undefined, '', 'non-valido', ['p', 'c']]) {
      expect(annoDaMostrare(anni, richiesto)).toBe(attivo);
    }
  });

  it('senza anni non mostra nulla', () => {
    expect(annoDaMostrare([], 'p')).toBeNull();
  });
});

describe('sezioniAssegnabili', () => {
  const sezioni = [
    { id: '1', anno_scolastico_id: 'a' },
    { id: '2', anno_scolastico_id: 'p' },
    { id: '3', anno_scolastico_id: 'c' },
  ];

  it("lascia solo le sezioni dell'anno attivo", () => {
    expect(sezioniAssegnabili(sezioni, 'a', null).map((s) => s.id)).toEqual(['1']);
  });

  it('tiene anche la sezione attuale del bambino', () => {
    expect(sezioniAssegnabili(sezioni, 'a', '3').map((s) => s.id)).toEqual(['1', '3']);
  });
});

describe('etichettaSezione', () => {
  const anni = [attivo, preparazione];

  it("usa solo il nome per una sezione dell'anno attivo", () => {
    expect(etichettaSezione({ nome: 'Girasoli', anno_scolastico_id: 'a' }, anni)).toBe('Girasoli');
  });

  it("aggiunge l'anno per una sezione di un altro anno", () => {
    expect(etichettaSezione({ nome: 'Girasoli', anno_scolastico_id: 'p' }, anni)).toBe('Girasoli (2027/2028)');
  });
});
