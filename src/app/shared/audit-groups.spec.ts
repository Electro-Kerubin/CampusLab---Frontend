import { groupByBooking, resourceOf } from './audit-groups';
import { AuditEvent, EventType } from '../models';

const event = (reservaId: string, tipo: EventType, timestamp: string, detalle = 'Evento') =>
  ({ id: timestamp + tipo, reservaId, tipo, timestamp, detalle, lab: 'Lab', usuario: 'ana' }) as AuditEvent;

describe('groupByBooking', () => {
  it('sin nombre de recurso muestra "—"', () => {
    expect(resourceOf(event('#1', 'CREADA', '1'))).toBe('—');
    expect(groupByBooking([event('#1', 'CREADA', '2026-12-01 10:00:00')])[0].recurso).toBe('—');
  });

  it('MODIFICADA no cambia el estado, salvo que sea el único evento', () => {
    const [g] = groupByBooking([
      event('#1', 'MODIFICADA', '2026-12-02 10:00:00'),
      event('#1', 'APROBADA', '2026-12-01 10:00:00'),
    ]);
    expect([g.estado, g.pasos, g.ultimoCambio]).toEqual(['APROBADA', 2, '2026-12-02 10:00:00']);

    const [solo] = groupByBooking([event('#2', 'MODIFICADA', '2026-12-01 10:00:00')]);
    expect([solo.estado, solo.pasos]).toEqual(['MODIFICADA', 1]);
  });

  it('si solo queda la cancelación en el período, marca un paso', () => {
    const [g] = groupByBooking([event('#3', 'CANCELADA', '2026-12-01 10:00:00')]);
    expect([g.cancelada, g.pasos]).toEqual([true, 1]);
  });
});
