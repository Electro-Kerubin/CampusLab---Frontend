import type { jsPDF } from 'jspdf';
import { AuditEvent } from '../models';
import { resourceOf } from '../shared/audit-groups';

const COLUMNS: { title: string; width: number; value: (e: AuditEvent) => string }[] = [
  { title: 'Fecha y hora', width: 34, value: (e) => e.timestamp },
  { title: 'Reserva', width: 16, value: (e) => e.reservaId },
  { title: 'Evento', width: 30, value: (e) => e.tipo.replace('_', ' ') },
  { title: 'Recurso', width: 55, value: (e) => resourceOf(e) },
  { title: 'Laboratorio', width: 46, value: (e) => e.lab },
  { title: 'Usuario', width: 50, value: (e) => e.usuario },
  { title: 'Rol', width: 36, value: (e) => e.rol },
];

/**
 * Celda CSV entre comillas. Los textos que empiezan con = + - @ se anteponen con un apóstrofo para que Excel no los
 * ejecute como fórmula (vienen de datos que escriben los usuarios).
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** CSV con ";" y BOM, que es como Excel en español lo abre con columnas y tildes correctas. */
export function buildAuditCsv(events: AuditEvent[]): string {
  const extra: typeof COLUMNS = [
    { title: 'IP origen', width: 0, value: (e) => e.ip },
    { title: 'Trace ID', width: 0, value: (e) => e.traceId },
    { title: 'Evento ID', width: 0, value: (e) => e.id },
    { title: 'Detalle', width: 0, value: (e) => e.detalle },
  ];
  const columns = [...COLUMNS, ...extra];
  const rows = [columns.map((c) => c.title), ...events.map((e) => columns.map((c) => c.value(e)))];
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

/** Tabla de eventos en A4 apaisado. Recibe la clase jsPDF para cargarla bajo demanda. */
export function buildAuditPdf(
  JsPdf: typeof jsPDF,
  input: { events: AuditEvent[]; period: string; filters: string; generatedAt: Date }
): jsPDF {
  const doc = new JsPdf({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = margin;

  doc.setFillColor('#5cb85c').rect(0, 0, pageW, 4, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(17, 24, 39).text('CampusLab — Auditoría y Trazabilidad', margin, y + 6);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(107, 114, 128);
  const generated = input.generatedAt.toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' });
  doc.text(`Generado el ${generated} · ${input.events.length} eventos`, margin, y + 12);
  doc.text(`Período: ${input.period}${input.filters ? ` · ${input.filters}` : ''}`, margin, y + 17);
  y += 22;

  const header = () => {
    doc.setFillColor(243, 244, 246).rect(margin, y, pageW - 2 * margin, 7, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(75, 85, 99);
    let x = margin;
    for (const c of COLUMNS) {
      doc.text(c.title, x + 2, y + 4.8);
      x += c.width;
    }
    y += 7;
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(55, 65, 81);
  };

  header();
  for (const e of input.events) {
    if (y + 6 > pageH - margin) {
      doc.addPage();
      y = margin;
      header();
    }
    let x = margin;
    for (const c of COLUMNS) {
      const lines = doc.splitTextToSize(c.value(e), c.width - 4) as string[];
      doc.text(lines.length > 1 ? `${lines[0].slice(0, -1)}…` : (lines[0] ?? ''), x + 2, y + 4);
      x += c.width;
    }
    doc.setDrawColor(243, 244, 246).line(margin, y + 6, pageW - margin, y + 6);
    y += 6;
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(156, 163, 175);
    doc.text(`Página ${p} de ${pages}`, pageW - margin, pageH - 7, { align: 'right' });
  }
  return doc;
}
