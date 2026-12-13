import { BookingStatus } from '../models';

/** Estados en los que tiene sentido mostrar el QR: aprobada y todavía sin devolver. */
export const QR_STATUSES: BookingStatus[] = ['APROBADA', 'EN_PREPARACION', 'EN_USO'];

/** El QR solo lleva el número de reserva: el permiso para operar lo da la sesión de quien escanea. */
export function scanUrl(bookingId: number, origin: string): string {
  return `${origin}/scan/${bookingId}`;
}

/**
 * Número de reserva de un texto escaneado o escrito: "381", "#381" o una dirección que termine en /scan/381.
 * Devuelve null para cualquier otra cosa: nunca se navega a la dirección leída del QR.
 */
export function parseScanText(text: string): number | null {
  const t = text.trim();
  const match = /^#?(\d{1,12})$/.exec(t) ?? /\/scan\/(\d{1,12})\/?$/.exec(t);
  const id = match ? Number(match[1]) : 0;
  return id > 0 ? id : null;
}
