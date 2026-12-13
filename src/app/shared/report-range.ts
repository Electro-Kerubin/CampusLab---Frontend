/**
 * Rango de fechas de Reportería. Las fechas van como YYYY-MM-DD en hora local y ambos días se incluyen,
 * igual que los parámetros from / to de /api/report/*.
 */
export type RangePreset = 'today' | '7d' | '30d' | 'month' | 'custom';

export interface ReportRange {
  preset: RangePreset;
  from: string;
  to: string;
}

export const RANGE_PRESETS: { id: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: 'month', label: 'Este mes' },
];

/** Mismo límite que aplican el BFF y ms-report. */
export const MAX_RANGE_DAYS = 366;

/** Hasta esta cantidad de días el gráfico va por hora; con más, por día. */
export const HOURLY_MAX_DAYS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

export function toIsoDate(d: Date): string {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Medianoche local de una fecha YYYY-MM-DD (new Date('YYYY-MM-DD') la tomaría en UTC). */
export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function presetRange(preset: Exclude<RangePreset, 'custom'>, now = new Date()): ReportRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = {
    today: today,
    '7d': addDays(today, -6),
    '30d': addDays(today, -29),
    month: new Date(today.getFullYear(), today.getMonth(), 1),
  }[preset];
  return { preset, from: toIsoDate(from), to: toIsoDate(today) };
}

/** Días del rango, ambos extremos incluidos. Se redondea para no perder un día con el cambio de horario. */
export function rangeDays(r: Pick<ReportRange, 'from' | 'to'>): number {
  return Math.round((parseIsoDate(r.to).getTime() - parseIsoDate(r.from).getTime()) / DAY_MS) + 1;
}

/** Fecha corta en formato chileno: 01-12-2026. */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

export function rangeLabel(r: ReportRange): string {
  const preset = RANGE_PRESETS.find((p) => p.id === r.preset);
  if (preset) return preset.label;
  return r.from === r.to ? formatDay(r.from) : `${formatDay(r.from)} al ${formatDay(r.to)}`;
}

/** Texto del período con las fechas siempre visibles (encabezado del PDF). */
export function rangeDetail(r: ReportRange): string {
  const dates = r.from === r.to ? formatDay(r.from) : `${formatDay(r.from)} al ${formatDay(r.to)}`;
  return r.preset === 'custom' ? dates : `${rangeLabel(r)} (${dates})`;
}

/** Error del rango personalizado, o null si es válido. */
export function validateRange(from: string, to: string, now = new Date()): string | null {
  if (!from || !to) return 'Indica la fecha desde y hasta.';
  if (to < from) return 'La fecha "desde" no puede ser posterior a "hasta".';
  if (from > toIsoDate(now)) return 'El rango no puede empezar en el futuro.';
  if (rangeDays({ from, to }) > MAX_RANGE_DAYS) return `El rango no puede superar ${MAX_RANGE_DAYS} días.`;
  return null;
}

/** ¿La fecha-hora (ISO, con o sin zona) cae en algún día del rango, en hora local? */
export function isInRange(dateTime: string | null | undefined, r: Pick<ReportRange, 'from' | 'to'>): boolean {
  if (!dateTime) return false;
  const d = new Date(dateTime);
  if (isNaN(d.getTime())) return false;
  const day = toIsoDate(d);
  return day >= r.from && day <= r.to;
}

/** Los días del rango, en orden. */
export function daysOf(r: Pick<ReportRange, 'from' | 'to'>): string[] {
  const out: string[] = [];
  const start = parseIsoDate(r.from);
  for (let i = 0; i < rangeDays(r); i++) out.push(toIsoDate(addDays(start, i)));
  return out;
}
