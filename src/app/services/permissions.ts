import { PageId, Role } from '../models';

/**
 * Roles que pueden ver cada pantalla (CONTEXT.md, sección 6). La usan las rutas, el menú y la carga de datos.
 * Es una ayuda de navegación: quien autoriza de verdad es el backend.
 */
export const SCREEN_ROLES: Readonly<Record<PageId, readonly Role[]>> = {
  dashboard: ['ADMIN', 'TECNICO', 'ESTUDIANTE', 'AUDITOR'],
  bookings: ['ADMIN', 'TECNICO', 'ESTUDIANTE'],
  calendar: ['ADMIN', 'TECNICO'],
  scan: ['ADMIN', 'TECNICO'],
  catalog: ['ADMIN', 'TECNICO'],
  reports: ['ADMIN', 'TECNICO'],
  audit: ['ADMIN', 'AUDITOR'],
};
