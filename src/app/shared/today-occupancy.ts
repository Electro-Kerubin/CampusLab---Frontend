import { Booking, BookingStatus, CatalogResource, STATUS_COLORS } from '../models';

/** Grupos de estado que se apilan en el gráfico. Las canceladas no ocupan nada y no se cuentan. */
export const OCCUPANCY_GROUPS: { label: string; statuses: BookingStatus[]; color: string }[] = [
  { label: 'Devueltas', statuses: ['DEVUELTA'], color: STATUS_COLORS.DEVUELTA },
  { label: 'En uso', statuses: ['EN_USO'], color: STATUS_COLORS.EN_USO },
  { label: 'Aprobadas / en preparación', statuses: ['APROBADA', 'EN_PREPARACION'], color: STATUS_COLORS.APROBADA },
  { label: 'Solicitadas (por aprobar)', statuses: ['SOLICITADA'], color: STATUS_COLORS.SOLICITADA },
];

export interface TodayOccupancy {
  /** Horas del día que muestra el gráfico (08 a 20, ampliado si hay reservas fuera de ese rango). */
  hours: number[];
  labels: string[];
  /** Una serie por grupo de estado: cuántas reservas ocupan cada hora. */
  series: { label: string; color: string; data: number[] }[];
  /** Por hora, los laboratorios ocupados y cuántas reservas tiene cada uno (de más a menos). */
  labsByHour: [string, number][][];
  /** Índice de la hora actual en `hours` (-1 si está fuera del rango). */
  currentIndex: number;
  /** Reservas de hoy que se cuentan (sin canceladas). */
  total: number;
}

const DEFAULT_FIRST_HOUR = 8;
const DEFAULT_LAST_HOUR = 20;

/**
 * Ocupación de HOY por hora: una reserva cuenta en cada hora que toca (una de 10:30 a 12:00 suma en las 10 y las 11),
 * apilada según su estado actual. Se calcula con las reservas ya cargadas, así que cambia apenas cambia una reserva.
 */
export function buildTodayOccupancy(bookings: Booking[], resources: CatalogResource[], now: Date): TodayOccupancy {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(dayStart.getTime() + 24 * 3600_000);
  const labOf = new Map(resources.map((r) => [r.id, r.labName ?? `Lab #${r.labId}`]));

  // Tramo de horas [desde, hasta) que ocupa cada reserva de hoy
  const today = bookings
    .filter((b) => b.status !== 'CANCELADA')
    .map((b) => ({ b, start: new Date(b.startTime), end: new Date(b.endTime) }))
    .filter(({ start, end }) => start < dayEnd && end > dayStart)
    .map(({ b, start, end }) => {
      const from = start <= dayStart ? 0 : start.getHours();
      const lastMinute = new Date(Math.min(end.getTime(), dayEnd.getTime()) - 1);
      return { b, from, to: lastMinute.getHours() + 1 };
    });

  const first = Math.min(DEFAULT_FIRST_HOUR, ...today.map((t) => t.from));
  const last = Math.max(DEFAULT_LAST_HOUR, ...today.map((t) => t.to - 1));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  const series = OCCUPANCY_GROUPS.map((g) => ({ label: g.label, color: g.color, data: hours.map(() => 0) }));
  const labCounts = hours.map(() => new Map<string, number>());
  for (const { b, from, to } of today) {
    const groupIndex = OCCUPANCY_GROUPS.findIndex((g) => g.statuses.includes(b.status));
    const lab = labOf.get(b.resourceId) ?? b.resourceNombre ?? `Recurso #${b.resourceId}`;
    for (let h = from; h < to; h++) {
      const i = h - first;
      series[groupIndex].data[i]++;
      labCounts[i].set(lab, (labCounts[i].get(lab) ?? 0) + 1);
    }
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hours,
    labels: hours.map((h) => `${pad(h)}:00`),
    series,
    labsByHour: labCounts.map((m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
    currentIndex: hours.indexOf(now.getHours()),
    total: today.length,
  };
}
