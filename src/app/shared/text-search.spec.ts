import { matchesText, normalizeText } from './text-search';

describe('text-search', () => {
  it('normalizeText quita tildes, diéresis y mayúsculas', () => {
    expect(normalizeText('  Química Orgánica ')).toBe('quimica organica');
    expect(normalizeText('PINGÜINO')).toBe('pinguino');
    expect(normalizeText('Peña')).toBe('pena');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(42)).toBe('42');
  });

  it('matchesText encuentra con o sin tildes, en cualquier dirección', () => {
    expect(matchesText('quimica', 'Laboratorio de Química Analítica')).toBeTrue();
    expect(matchesText('QUÍMICA', 'laboratorio de quimica')).toBeTrue();
    expect(matchesText('biologia', 'Laboratorio de Biología Molecular')).toBeTrue();
    expect(matchesText('electronica', null, 'Laboratorio de Electrónica')).toBeTrue();
    expect(matchesText('fisica', 'Laboratorio de Química')).toBeFalse();
  });

  it('un término vacío calza con todo', () => {
    expect(matchesText('', 'cualquier cosa')).toBeTrue();
    expect(matchesText('   ', null)).toBeTrue();
  });
});
