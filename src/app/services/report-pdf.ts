import type { jsPDF } from 'jspdf';

export interface ReportPdfInput {
  generatedAt: Date;
  kpis: { label: string; value: string }[];
  /** Gráficos de Chart.js como imagen PNG (canvas.toDataURL) y su proporción ancho/alto. */
  charts: { title: string; subtitle?: string; image: string; aspect: number }[];
  topResources: { name: string; usos: number }[];
  statusDistribution: { label: string; value: number; color: string }[];
}

const BRAND = '#5cb85c';
const MARGIN = 15;
const GAP = 8;

/**
 * Arma el PDF de Reportería: KPIs, cada gráfico, el ranking de recursos y la distribución de estados.
 * Recibe la clase jsPDF para poder cargarla bajo demanda (import dinámico) y no engordar el bundle inicial.
 */
export function buildReportPdf(JsPdf: typeof jsPDF, input: ReportPdfInput): jsPDF {
  const doc = new JsPdf({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - 2 * MARGIN;
  let y = MARGIN;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - MARGIN) {
      doc.addPage();
      y = MARGIN;
    }
  };
  const sectionTitle = (title: string, subtitle?: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(17, 24, 39);
    doc.text(title, MARGIN, y + 5);
    if (subtitle) {
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(156, 163, 175);
      doc.text(subtitle, pageW - MARGIN, y + 5, { align: 'right' });
    }
    y += 9;
  };

  // Encabezado
  doc.setFillColor(BRAND).rect(0, 0, pageW, 4, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(17, 24, 39);
  doc.text('CampusLab — Reportería & Analítica', MARGIN, y + 8);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(107, 114, 128);
  doc.text(`Generado el ${input.generatedAt.toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' })}`, MARGIN, y + 14);
  y += 22;

  // KPIs en tarjetas
  if (input.kpis.length) {
    const cardW = (contentW - GAP * (input.kpis.length - 1)) / input.kpis.length;
    input.kpis.forEach((k, i) => {
      const x = MARGIN + i * (cardW + GAP);
      doc.setDrawColor(229, 231, 235).setFillColor(249, 250, 251).roundedRect(x, y, cardW, 20, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(17, 24, 39);
      doc.text(k.value, x + 4, y + 9);
      doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(107, 114, 128);
      doc.text(doc.splitTextToSize(k.label, cardW - 8), x + 4, y + 14.5);
    });
    y += 20 + GAP + 2;
  }

  // Gráficos (como imagen, manteniendo la proporción)
  for (const c of input.charts) {
    const w = contentW;
    const h = Math.min(w / (c.aspect || 2), 90);
    const imgW = h * (c.aspect || 2);
    ensureSpace(h + 14);
    sectionTitle(c.title, c.subtitle);
    doc.addImage(c.image, 'PNG', MARGIN + (contentW - imgW) / 2, y, imgW, h);
    y += h + GAP;
  }

  // Recursos más usados: barras horizontales
  sectionTitle('Recursos más usados', 'últimos 7 días');
  if (!input.topResources.length) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(156, 163, 175).text('Sin datos', MARGIN, y + 4);
    y += 10;
  } else {
    const max = Math.max(...input.topResources.map((r) => r.usos), 1);
    const labelW = 70;
    const barMaxW = contentW - labelW - 18;
    input.topResources.forEach((r, i) => {
      ensureSpace(8);
      doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(55, 65, 81);
      doc.text(`${i + 1}. ${doc.splitTextToSize(r.name, labelW - 4)[0]}`, MARGIN, y + 4);
      doc.setFillColor(243, 244, 246).rect(MARGIN + labelW, y + 1.2, barMaxW, 3.5, 'F');
      doc.setFillColor(BRAND).rect(MARGIN + labelW, y + 1.2, (r.usos / max) * barMaxW, 3.5, 'F');
      doc.setFont('helvetica', 'bold').text(`${r.usos}`, pageW - MARGIN, y + 4, { align: 'right' });
      y += 7;
    });
    y += GAP - 3;
  }

  // Distribución de estados: tabla con color, cantidad y porcentaje
  sectionTitle('Distribución de estados', 'todas las reservas');
  const total = input.statusDistribution.reduce((s, e) => s + e.value, 0);
  if (!total) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(156, 163, 175).text('Sin reservas', MARGIN, y + 4);
  } else {
    input.statusDistribution.forEach((e) => {
      ensureSpace(7);
      doc.setFillColor(e.color).circle(MARGIN + 2, y + 2.8, 1.8, 'F');
      doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(55, 65, 81).text(e.label, MARGIN + 7, y + 4);
      doc.setFont('helvetica', 'bold').text(`${e.value}`, MARGIN + 80, y + 4, { align: 'right' });
      doc.setFont('helvetica', 'normal').setTextColor(107, 114, 128);
      doc.text(`${Math.round((e.value / total) * 100)}%`, MARGIN + 100, y + 4, { align: 'right' });
      y += 6.5;
    });
    doc.setDrawColor(229, 231, 235).line(MARGIN, y, MARGIN + 100, y);
    doc.setFont('helvetica', 'bold').setTextColor(17, 24, 39).text('Total', MARGIN + 7, y + 5);
    doc.text(`${total}`, MARGIN + 80, y + 5, { align: 'right' });
  }

  // Pie de página con numeración
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(156, 163, 175);
    doc.text('CampusLab · Datos de ms-campuslab-report y ms-campuslab-bookings', MARGIN, pageH - 7);
    doc.text(`Página ${p} de ${pages}`, pageW - MARGIN, pageH - 7, { align: 'right' });
  }
  return doc;
}
