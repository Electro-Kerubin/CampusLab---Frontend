import {
  daysOf,
  formatDay,
  isInRange,
  parseIsoDate,
  presetRange,
  rangeDays,
  rangeDetail,
  rangeLabel,
  toIsoDate,
  validateRange,
} from './report-range';

describe('report-range', () => {
  const now = new Date(2026, 11, 11, 15, 45); // 11-12-2026 15:45 local

  it('toIsoDate / parseIsoDate trabajan en hora local', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    const d = parseIsoDate('2026-03-09');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 9, 0]);
  });

  it('presetRange arma los atajos incluyendo el día de hoy', () => {
    expect(presetRange('today', now)).toEqual({ preset: 'today', from: '2026-12-11', to: '2026-12-11' });
    expect(presetRange('7d', now)).toEqual({ preset: '7d', from: '2026-12-05', to: '2026-12-11' });
    expect(presetRange('30d', now)).toEqual({ preset: '30d', from: '2026-11-12', to: '2026-12-11' });
    expect(presetRange('month', now)).toEqual({ preset: 'month', from: '2026-12-01', to: '2026-12-11' });
  });

  it('rangeDays cuenta ambos extremos, también con cambio de horario', () => {
    expect(rangeDays({ from: '2026-12-11', to: '2026-12-11' })).toBe(1);
    expect(rangeDays({ from: '2026-12-05', to: '2026-12-11' })).toBe(7);
    expect(rangeDays({ from: '2026-09-01', to: '2026-09-30' })).toBe(30); // Chile cambia de horario en septiembre
    expect(daysOf({ from: '2026-11-29', to: '2026-12-02' })).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('las etiquetas usan el nombre del atajo o las fechas en formato chileno', () => {
    expect(formatDay('2026-12-01')).toBe('01-12-2026');
    expect(rangeLabel(presetRange('7d', now))).toBe('Últimos 7 días');
    expect(rangeDetail(presetRange('7d', now))).toBe('Últimos 7 días (05-12-2026 al 11-12-2026)');
    expect(rangeLabel({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' })).toBe('01-12-2026 al 07-12-2026');
    expect(rangeDetail({ preset: 'custom', from: '2026-12-03', to: '2026-12-03' })).toBe('03-12-2026');
  });

  it('validateRange rechaza rangos vacíos, invertidos, futuros o demasiado largos', () => {
    expect(validateRange('2026-12-01', '2026-12-07', now)).toBeNull();
    expect(validateRange('', '2026-12-07', now)).toContain('desde y hasta');
    expect(validateRange('2026-12-08', '2026-12-07', now)).toContain('posterior');
    expect(validateRange('2026-12-12', '2026-12-20', now)).toContain('futuro');
    expect(validateRange('2025-01-01', '2026-12-01', now)).toContain('366');
  });

  it('isInRange compara el día local de la fecha-hora', () => {
    const r = { from: '2026-12-01', to: '2026-12-07' };
    expect(isInRange('2026-12-01T00:00:00', r)).toBeTrue();
    expect(isInRange('2026-12-07T23:59:59', r)).toBeTrue();
    expect(isInRange('2026-11-30T23:59:59', r)).toBeFalse();
    expect(isInRange('2026-12-08T00:00:00', r)).toBeFalse();
    expect(isInRange(null, r)).toBeFalse();
    expect(isInRange('no es fecha', r)).toBeFalse();
  });
});
