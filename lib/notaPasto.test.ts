import { describe, expect, it } from 'vitest';
import { NOTA_PASTO_MAX, normalizzaNotaPasto } from './notaPasto';

describe('normalizzaNotaPasto', () => {
  it('il limite è 500 caratteri', () => {
    expect(NOTA_PASTO_MAX).toBe(500);
  });

  it('toglie gli spazi ai bordi', () => {
    expect(normalizzaNotaPasto('  Pasto in bianco ')).toEqual({ ok: true, valore: 'Pasto in bianco' });
  });

  it('vuoto o solo spazi cancella la nota (null)', () => {
    expect(normalizzaNotaPasto('  ')).toEqual({ ok: true, valore: null });
    expect(normalizzaNotaPasto(null)).toEqual({ ok: true, valore: null });
  });

  it('accetta 500 caratteri e rifiuta 501, contando per punti di codice', () => {
    expect(normalizzaNotaPasto('x'.repeat(500)).ok).toBe(true);
    const troppo = normalizzaNotaPasto('x'.repeat(501));
    expect(troppo.ok).toBe(false);
    expect(normalizzaNotaPasto('😀'.repeat(500)).ok).toBe(true);
    expect(normalizzaNotaPasto('😀'.repeat(501)).ok).toBe(false);
  });
});
