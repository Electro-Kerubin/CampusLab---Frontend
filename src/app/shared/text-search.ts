/**
 * Texto listo para comparar en los buscadores: minúsculas, sin tildes ni diéresis y sin espacios en los extremos.
 * Así "quimica" encuentra "Química" y "QUÍMICA" encuentra "química". La ñ se trata como n ("pena" encuentra "Peña").
 */
export function normalizeText(value: string | number | null | undefined): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** true si algún campo contiene el término (ignorando tildes y mayúsculas). Un término vacío calza con todo. */
export function matchesText(term: string | null | undefined, ...fields: (string | number | null | undefined)[]): boolean {
  const t = normalizeText(term);
  return !t || fields.some((f) => normalizeText(f).includes(t));
}

/** "Nombre · Laboratorio": identifica un recurso cuando el mismo nombre existe en varios laboratorios. */
export function resourceLabel(r: { name: string; labName?: string | null }): string {
  return r.labName ? `${r.name} · ${r.labName}` : r.name;
}
