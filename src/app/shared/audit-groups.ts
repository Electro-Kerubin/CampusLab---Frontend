import { AuditEvent, EventType } from '../models';

/** Pasos del flujo normal de una reserva, en orden. */
export const AUDIT_FLOW: EventType[] = ['CREADA', 'APROBADA', 'EN_PREPARACION', 'EN_USO', 'DEVUELTA'];

export interface AuditGroup {
  reservaId: string;
  recurso: string;
  lab: string;
  /** Estado según el último evento (MODIFICADA no cambia el estado). */
  estado: EventType;
  cancelada: boolean;
  /** Cuántos pasos de AUDIT_FLOW alcanzó la reserva. */
  pasos: number;
  ultimoCambio: string;
  /** Quién hizo el último cambio. */
  usuario: string;
  /** Del más antiguo al más reciente. */
  events: AuditEvent[];
}

/** El BFF arma el detalle como "descripción · nombre del recurso"; sin nombre se muestra "—". */
export function resourceOf(e: AuditEvent): string {
  const i = e.detalle.lastIndexOf(' · ');
  return i === -1 ? '—' : e.detalle.slice(i + 3);
}

/**
 * Agrupa los eventos por reserva, con la reserva de cambio más reciente primero. El estado sale del último evento del
 * período consultado, y los pasos anteriores se dan por hechos aunque sus eventos queden fuera del período.
 */
export function groupByBooking(events: AuditEvent[]): AuditGroup[] {
  const byBooking = new Map<string, AuditEvent[]>();
  for (const e of events) {
    const list = byBooking.get(e.reservaId);
    if (list) list.push(e);
    else byBooking.set(e.reservaId, [e]);
  }

  const groups = [...byBooking.entries()].map(([reservaId, list]): AuditGroup => {
    const ordered = [...list].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const last = ordered[ordered.length - 1];
    const estado = [...ordered].reverse().find((e) => e.tipo !== 'MODIFICADA')?.tipo ?? last.tipo;
    const cancelada = estado === 'CANCELADA';
    // Una cancelada llegó hasta donde indiquen sus eventos anteriores (como mínimo, fue creada)
    const pasos = Math.max(1, ...ordered.map((e) => AUDIT_FLOW.indexOf(e.tipo) + 1));
    const withResource = ordered.find((e) => resourceOf(e) !== '—');
    return {
      reservaId,
      recurso: withResource ? resourceOf(withResource) : '—',
      lab: last.lab,
      estado,
      cancelada,
      pasos: cancelada ? pasos : Math.max(1, AUDIT_FLOW.indexOf(estado) + 1),
      ultimoCambio: last.timestamp,
      usuario: last.usuario,
      events: ordered,
    };
  });

  return groups.sort((a, b) => b.ultimoCambio.localeCompare(a.ultimoCambio));
}
