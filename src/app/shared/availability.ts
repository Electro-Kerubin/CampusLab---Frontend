import { Booking, BookingStatus } from '../models';
import { toIsoDate } from './report-range';

/** Estados que ocupan el recurso (los mismos que usa ms-bookings para rechazar solapes). */
export const BLOCKING_STATUSES: BookingStatus[] = ['SOLICITADA', 'APROBADA', 'EN_PREPARACION', 'EN_USO'];

export interface Slot {
  /** YYYY-MM-DD */
  date: string;
  hour: number;
  booking: Booking | null;
  /** La hora ya empezó: no se puede reservar. */
  past: boolean;
}

export interface WeekDay {
  date: string;
  isToday: boolean;
  slots: Slot[];
}

/** Lunes de la semana de una fecha. */
export function weekStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}

/** Semana (lunes a domingo) de un recurso, con las 24 horas de cada día. */
export function buildWeek(bookings: Booking[], resourceId: number, monday: Date, now: Date): WeekDay[] {
  const dayAt = (i: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
  const hourAt = (day: Date, hour: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
  const from = dayAt(0).getTime();
  const to = dayAt(7).getTime();

  const active = bookings
    .filter((b) => b.resourceId === resourceId && BLOCKING_STATUSES.includes(b.status))
    .map((b) => ({ booking: b, start: new Date(b.startTime).getTime(), end: new Date(b.endTime).getTime() }))
    .filter((b) => b.start < to && b.end > from);

  return Array.from({ length: 7 }, (_, i) => {
    const day = dayAt(i);
    const date = toIsoDate(day);
    return {
      date,
      isToday: date === toIsoDate(now),
      slots: Array.from({ length: 24 }, (_, hour) => {
        const begin = hourAt(day, hour).getTime();
        const finish = hourAt(day, hour + 1).getTime();
        const hit = active.find((b) => b.start < finish && b.end > begin);
        return { date, hour, booking: hit?.booking ?? null, past: begin <= now.getTime() };
      }),
    };
  });
}
