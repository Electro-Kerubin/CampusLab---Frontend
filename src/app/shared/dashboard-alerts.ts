import { Booking, CatalogResource } from '../models';

/** Reservas en uso cuyo horario ya terminó, la más atrasada primero. */
export function overdueReturns(bookings: Booking[], now: Date): Booking[] {
  return bookings
    .filter((b) => b.status === 'EN_USO' && new Date(b.endTime).getTime() < now.getTime())
    .sort((a, b) => a.endTime.localeCompare(b.endTime));
}

/** Insumos en o bajo su umbral de reposición (sin contar los dados de baja), el más escaso primero. */
export function lowStock(resources: CatalogResource[]): CatalogResource[] {
  return resources
    .filter(
      (r) =>
        r.resourceType === 'INSUMO' &&
        r.status !== 'BAJA' &&
        r.reorderThreshold != null &&
        r.quantityAvailable != null &&
        r.quantityAvailable <= r.reorderThreshold
    )
    .sort((a, b) => a.quantityAvailable! - a.reorderThreshold! - (b.quantityAvailable! - b.reorderThreshold!));
}

/** "hace 35 min", "hace 5 h", "hace 3 días". */
export function elapsed(since: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
}
