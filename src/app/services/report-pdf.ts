import type { jsPDF } from 'jspdf';

export interface ReportPdfInput {
  generatedAt: Date;
  /** Período filtrado, p. ej. "Últimos 7 días (05-12-2026 al 11-12-2026)". */
  period?: string;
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
  if (input.period) {
    doc.setFont('helvetica', 'bold').setTextColor(55, 65, 81);
    doc.text(`Período: ${input.period}`, MARGIN, y + 19);
    y += 5;
  }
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
  sectionTitle('Recursos más usados', input.period);
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(156, 163, 175);
  doc.text('Unidades usadas: cada reserva cuenta una vez, al pasar a En Uso', MARGIN, y);
  y += 4;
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

  // Distribución de estados: dona dibujada en el PDF con el % en cada segmento y leyenda con cantidad y %
  sectionTitle('Distribución de estados', input.period);
  const total = input.statusDistribution.reduce((s, e) => s + e.value, 0);
  if (!total) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(156, 163, 175).text('Sin reservas', MARGIN, y + 4);
  } else {
    const rows = input.statusDistribution.filter((e) => e.value > 0);
    const legendH = (rows.length + 1) * 6.5 + 4;
    const chartH = Math.max(2 * DONUT_R + 6, legendH);
    ensureSpace(chartH);
    const cx = MARGIN + DONUT_R + 3;
    const cy = y + chartH / 2;
    drawDonut(doc, cx, cy, rows, total);

    // Leyenda a la derecha de la dona
    const lx = MARGIN + 2 * DONUT_R + 18;
    const colCount = lx + 62;
    const colPct = lx + 84;
    let ly = cy - legendH / 2 + 4;
    rows.forEach((e) => {
      doc.setFillColor(e.color).roundedRect(lx, ly - 2.9, 3.6, 3.6, 0.6, 0.6, 'F');
      doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(55, 65, 81).text(e.label, lx + 6, ly);
      doc.setFont('helvetica', 'bold').text(`${e.value}`, colCount, ly, { align: 'right' });
      doc.setFont('helvetica', 'normal').setTextColor(107, 114, 128).text(percent(e.value, total), colPct, ly, { align: 'right' });
      ly += 6.5;
    });
    doc.setDrawColor(229, 231, 235).line(lx, ly - 3.5, colPct, ly - 3.5);
    doc.setFont('helvetica', 'bold').setTextColor(17, 24, 39).text('Total', lx + 6, ly + 1);
    doc.text(`${total}`, colCount, ly + 1, { align: 'right' });
    doc.text('100%', colPct, ly + 1, { align: 'right' });
    y += chartH + GAP;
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

const DONUT_R = 26;
const DONUT_INNER = 0.55;

function percent(value: number, total: number): string {
  const pct = (value / total) * 100;
  return `${pct < 10 && pct % 1 !== 0 ? pct.toFixed(1).replace('.', ',') : Math.round(pct)}%`;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Dona vectorial: cada segmento es un polígono (arco exterior + arco interior) relleno con su color. Empieza arriba y
 * avanza en sentido horario, igual que Chart.js. El porcentaje va centrado en el segmento si cabe (>= 5 %).
 */
function drawDonut(
  doc: jsPDF,
  cx: number,
  cy: number,
  rows: { label: string; value: number; color: string }[],
  total: number
): void {
  const rOut = DONUT_R;
  const rIn = DONUT_R * DONUT_INNER;
  let angle = -Math.PI / 2;
  for (const e of rows) {
    const sweep = (e.value / total) * Math.PI * 2;
    const steps = Math.max(2, Math.ceil(sweep / (Math.PI / 60)));
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const a = angle + (sweep * i) / steps;
      pts.push([cx + rOut * Math.cos(a), cy + rOut * Math.sin(a)]);
    }
    for (let i = steps; i >= 0; i--) {
      const a = angle + (sweep * i) / steps;
      pts.push([cx + rIn * Math.cos(a), cy + rIn * Math.sin(a)]);
    }
    const deltas = pts.slice(1).map(([x, yy], i) => [x - pts[i][0], yy - pts[i][1]]);
    doc.setFillColor(e.color).setDrawColor(255, 255, 255).setLineWidth(0.6);
    doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], 'FD', true);

    if (e.value / total >= 0.05) {
      const mid = angle + sweep / 2;
      const rText = (rOut + rIn) / 2;
      const [r, g, b] = hexToRgb(e.color);
      // Texto oscuro sobre colores claros (amarillo, celeste), blanco sobre el resto
      const light = 0.299 * r + 0.587 * g + 0.114 * b > 170;
      doc.setFont('helvetica', 'bold').setFontSize(7.5);
      if (light) doc.setTextColor(31, 41, 55);
      else doc.setTextColor(255, 255, 255);
      doc.text(percent(e.value, total), cx + rText * Math.cos(mid), cy + rText * Math.sin(mid) + 1.2, { align: 'center' });
    }
    angle += sweep;
  }
  doc.setLineWidth(0.2);
  // Total al centro
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(17, 24, 39).text(`${total}`, cx, cy + 1, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(7).setTextColor(107, 114, 128).text('reservas', cx, cy + 5, { align: 'center' });
}
