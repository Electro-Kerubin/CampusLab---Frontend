import { parseScanText, scanUrl } from './booking-qr';
import { buildWeek, weekStart } from './availability';
import { elapsed, lowStock, overdueReturns } from './dashboard-alerts';
import { prefillFrom } from '../pages/bookings-page.component';
import { scanAction } from '../pages/scan-result-page.component';
import { Booking, BookingStatus, CatalogResource } from '../models';

const booking = (id: number, status: BookingStatus, startTime: string, endTime: string, resourceId = 1) =>
  ({ id, status, startTime, endTime, resourceId, studentEmail: `a${id}@duocuc.cl` }) as Booking;

describe('QR de reservas', () => {
  it('el QR lleva la dirección de escaneo', () => {
    expect(scanUrl(381, 'https://lab.cl')).toBe('https://lab.cl/scan/381');
  });

  it('solo acepta números de reserva o direcciones /scan/N', () => {
    expect(parseScanText('381')).toBe(381);
    expect(parseScanText(' #381 ')).toBe(381);
    expect(parseScanText('http://localhost:4200/scan/381/')).toBe(381);
    for (const bad of ['', '0', 'abc', 'https://otro.com/pagar/1', 'javascript:alert(1)', '12a']) {
      expect(parseScanText(bad)).withContext(bad).toBeNull();
    }
  });
});

describe('calendario de disponibilidad', () => {
  const now = new Date(2026, 11, 9, 10, 30); // miércoles 9-dic

  it('la semana parte el lunes', () => {
    expect(weekStart(now)).toEqual(new Date(2026, 11, 7));
    expect(weekStart(new Date(2026, 11, 13))).toEqual(new Date(2026, 11, 7)); // domingo
  });

  it('marca las horas ocupadas solo por reservas activas del recurso y las horas pasadas', () => {
    const week = buildWeek(
      [
        booking(1, 'APROBADA', '2026-12-10T10:30:00', '2026-12-10T12:00:00'),
        booking(2, 'CANCELADA', '2026-12-10T14:00:00', '2026-12-10T15:00:00'),
        booking(3, 'EN_USO', '2026-12-10T16:00:00', '2026-12-10T17:00:00', 99),
      ],
      1,
      weekStart(now),
      now
    );
    const thursday = week[3];
    const at = (h: number) => thursday.slots.find((s) => s.hour === h)!;
    expect([at(10).booking?.id, at(11).booking?.id, at(12).booking]).toEqual([1, 1, null]);
    expect(at(14).booking).toBeNull();
    expect(at(16).booking).toBeNull();
    expect(week[2].isToday).toBeTrue();
    expect(week[2].slots.find((s) => s.hour === 10)!.past).toBeTrue();
    expect(week[2].slots.find((s) => s.hour === 11)!.past).toBeFalse();
  });

  it('muestra las 24 horas del día, incluidas las reservas de madrugada o de noche', () => {
    const week = buildWeek([booking(1, 'SOLICITADA', '2026-12-08T00:00:00', '2026-12-08T23:30:00')], 1, weekStart(now), now);
    expect(week.map((d) => d.slots.length)).toEqual([24, 24, 24, 24, 24, 24, 24]);
    expect([week[1].slots[0].booking?.id, week[1].slots[23].booking?.id]).toEqual([1, 1]);
    expect(week[0].slots[23].booking).toBeNull();
  });

  it('prefillFrom valida los parámetros que llegan del calendario', () => {
    const params = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
    const ok = { new: '1', resourceId: '5', date: '2026-12-20', start: '09:00' };
    expect(prefillFrom(params(ok))).toEqual({ resourceId: 5, date: '2026-12-20', start: '09:00', end: '10:00' });
    expect(prefillFrom(params({ ...ok, start: '23:00' }))!.end).toBe('23:59');
    for (const bad of [{ new: '' }, { resourceId: 'x' }, { date: 'mañana' }, { start: '25:00' }]) {
      expect(prefillFrom(params({ ...ok, ...bad }))).toBeNull();
    }
  });
});

describe('alertas del dashboard', () => {
  const now = new Date(2026, 11, 12, 12, 0);

  it('devoluciones atrasadas: solo EN_USO vencidas, la más antigua primero', () => {
    const list = overdueReturns(
      [
        booking(1, 'EN_USO', '2026-12-12T09:00:00', '2026-12-12T11:00:00'),
        booking(2, 'EN_USO', '2026-12-10T09:00:00', '2026-12-10T11:00:00'),
        booking(3, 'EN_USO', '2026-12-12T11:00:00', '2026-12-12T13:00:00'),
        booking(4, 'DEVUELTA', '2026-12-01T09:00:00', '2026-12-01T11:00:00'),
      ],
      now
    );
    expect(list.map((b) => b.id)).toEqual([2, 1]);
  });

  it('poco stock: insumos en o bajo el umbral', () => {
    const r = (id: number, extra: Partial<CatalogResource>) =>
      ({ id, resourceType: 'INSUMO', status: 'DISPONIBLE', quantityAvailable: 10, reorderThreshold: 5, ...extra }) as CatalogResource;
    const list = lowStock([
      r(1, {}),
      r(2, { quantityAvailable: 5 }),
      r(3, { quantityAvailable: 0 }),
      r(4, { quantityAvailable: 0, status: 'BAJA' }),
      r(5, { quantityAvailable: 0, resourceType: 'EQUIPO' }),
      r(6, { quantityAvailable: 0, reorderThreshold: null }),
    ]);
    expect(list.map((x) => x.id)).toEqual([3, 2]);
  });

  it('elapsed usa minutos, horas o días', () => {
    expect(elapsed('2026-12-12T11:25:00', now)).toBe('hace 35 min');
    expect(elapsed('2026-12-12T07:00:00', now)).toBe('hace 5 h');
    expect(elapsed('2026-12-11T11:00:00', now)).toBe('hace 1 día');
    expect(elapsed('2026-12-09T11:00:00', now)).toBe('hace 3 días');
  });
});

describe('acción al escanear', () => {
  const now = new Date(2026, 11, 12, 10, 0);
  const today = (status: BookingStatus) => booking(1, status, '2026-12-12T09:00:00', '2026-12-12T11:00:00');

  it('ofrece el siguiente paso según el estado', () => {
    expect(scanAction(today('APROBADA'), now).next).toBe('EN_PREPARACION');
    expect(scanAction(today('EN_PREPARACION'), now).next).toBe('EN_USO');
    expect(scanAction(today('EN_USO'), now)).toEqual({ next: 'DEVUELTA', label: 'Recibir devolución', message: '', canCancel: false });
  });

  it('no ofrece nada si no corresponde, y avisa el motivo', () => {
    expect(scanAction(today('SOLICITADA'), now)).toEqual(jasmine.objectContaining({ next: 'APROBADA', canCancel: true }));
    for (const status of ['DEVUELTA', 'CANCELADA'] as BookingStatus[]) {
      expect(scanAction(today(status), now).next).toBeNull();
    }
    const tomorrow = booking(1, 'APROBADA', '2026-12-13T09:00:00', '2026-12-13T11:00:00');
    expect(scanAction(tomorrow, now).message).toContain('13-12-2026');
    const old = booking(1, 'EN_PREPARACION', '2026-12-10T09:00:00', '2026-12-10T11:00:00');
    expect(scanAction(old, now)).toEqual({ next: null, label: '', message: 'El horario de la reserva ya pasó.', canCancel: true });
    const late = booking(1, 'EN_USO', '2026-12-10T09:00:00', '2026-12-10T11:00:00');
    expect(scanAction(late, now).message).toBe('Devolución atrasada.');
  });
});
