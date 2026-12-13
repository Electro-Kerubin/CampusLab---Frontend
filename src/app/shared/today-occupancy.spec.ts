import { Booking, BookingStatus, CatalogResource } from '../models';
import { buildTodayOccupancy } from './today-occupancy';

const NOW = new Date(2026, 11, 10, 22, 10); // jueves 10-12-2026 22:10

const booking = (id: number, status: BookingStatus, start: string, end: string, resourceId = 1): Booking =>
  ({ id, status, startTime: start, endTime: end, resourceId, resourceNombre: null }) as Booking;
const resources = [
  { id: 1, labId: 1, labName: 'Laboratorio de Química' },
  { id: 2, labId: 2, labName: 'Biblioteca Central' },
] as CatalogResource[];

const series = (o: ReturnType<typeof buildTodayOccupancy>, label: string, hour: number) =>
  o.series.find((s) => s.label === label)!.data[o.hours.indexOf(hour)];

describe('buildTodayOccupancy', () => {
  it('sin reservas muestra de 08 a 20 con todo en 0', () => {
    const o = buildTodayOccupancy([], resources, NOW);
    expect(o.hours[0]).toBe(8);
    expect(o.hours.at(-1)).toBe(20);
    expect(o.total).toBe(0);
    expect(o.currentIndex).toBe(-1); // las 22 quedan fuera del rango por defecto
  });

  it('el caso reportado: una reserva EN_USO hoy a las 22:30 aparece en la hora 22, marcada como "ahora"', () => {
    const o = buildTodayOccupancy(
      [booking(583, 'EN_USO', '2026-12-10T22:30:00', '2026-12-10T22:45:00')], resources, NOW);
    expect(o.hours.at(-1)).toBe(22); // el rango se amplía para incluirla
    expect(series(o, 'En uso', 22)).toBe(1);
    expect(o.labels[o.currentIndex]).toBe('22:00');
    expect(o.labsByHour[o.hours.indexOf(22)]).toEqual([['Laboratorio de Química', 1]]);
  });

  it('una reserva cuenta en cada hora que ocupa; si termina a la hora en punto no suma la siguiente', () => {
    const o = buildTodayOccupancy(
      [booking(1, 'APROBADA', '2026-12-10T10:30:00', '2026-12-10T12:00:00')], resources, NOW);
    const label = 'Aprobadas / en preparación';
    expect([series(o, label, 9), series(o, label, 10), series(o, label, 11), series(o, label, 12)]).toEqual([0, 1, 1, 0]);
  });

  it('agrupa por estado, no cuenta canceladas ni reservas de otros días', () => {
    const o = buildTodayOccupancy([
      booking(1, 'DEVUELTA', '2026-12-10T09:00:00', '2026-12-10T10:00:00'),
      booking(2, 'SOLICITADA', '2026-12-10T09:00:00', '2026-12-10T10:00:00', 2),
      booking(3, 'EN_PREPARACION', '2026-12-10T09:15:00', '2026-12-10T09:45:00'),
      booking(4, 'CANCELADA', '2026-12-10T09:00:00', '2026-12-10T10:00:00'),
      booking(5, 'APROBADA', '2026-12-11T09:00:00', '2026-12-11T10:00:00'),
    ], resources, NOW);

    expect(o.total).toBe(3);
    expect(series(o, 'Devueltas', 9)).toBe(1);
    expect(series(o, 'Solicitadas (por aprobar)', 9)).toBe(1);
    expect(series(o, 'Aprobadas / en preparación', 9)).toBe(1);
    expect(o.labsByHour[o.hours.indexOf(9)]).toEqual([['Laboratorio de Química', 2], ['Biblioteca Central', 1]]);
  });

  it('una reserva que viene de ayer ocupa desde las 00 de hoy', () => {
    const o = buildTodayOccupancy(
      [booking(1, 'EN_USO', '2026-12-09T23:00:00', '2026-12-10T01:30:00')], resources, NOW);
    expect(o.hours[0]).toBe(0);
    expect([series(o, 'En uso', 0), series(o, 'En uso', 1), series(o, 'En uso', 2)]).toEqual([1, 1, 0]);
  });

  it('si el recurso no está en el catálogo usa el nombre que trae la reserva', () => {
    const o = buildTodayOccupancy(
      [{ ...booking(1, 'EN_USO', '2026-12-10T10:00:00', '2026-12-10T11:00:00', 99), resourceNombre: 'Sala X' }],
      resources, NOW);
    expect(o.labsByHour[o.hours.indexOf(10)]).toEqual([['Sala X', 1]]);
  });
});
