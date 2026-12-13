import { jsPDF } from 'jspdf';
import { buildReportPdf, ReportPdfInput } from './report-pdf';

/** PNG de 2x1 px, suficiente para que jsPDF acepte la imagen. */
function tinyPng(): string {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 1;
  return c.toDataURL('image/png');
}

const input = (extra: Partial<ReportPdfInput> = {}): ReportPdfInput => ({
  generatedAt: new Date(2026, 11, 10, 15, 30),
  kpis: [
    { label: 'Reservas (24h)', value: '88' },
    { label: 'Tasa Aprobacion (todas)', value: '78%' },
  ],
  charts: [
    { title: 'Reservas por hora', image: tinyPng(), aspect: 3 },
    { title: 'Tiempo de ciclo', subtitle: 'SOLICITADA -> DEVUELTA', image: tinyPng(), aspect: 3 },
  ],
  topResources: [
    { name: 'Microscopio optico Zeiss', usos: 30 },
    { name: 'Impresora 3D Ultimaker', usos: 12 },
  ],
  statusDistribution: [
    { label: 'Devuelta', value: 148, color: '#9ca3af' },
    { label: 'Cancelada', value: 31, color: '#f87171' },
  ],
  ...extra,
});

describe('buildReportPdf', () => {
  it('incluye encabezado, KPIs, cada gráfico, el ranking y la distribución de estados', () => {
    const addImage = spyOn(jsPDF.API as unknown as { addImage: () => unknown }, 'addImage').and.callThrough();
    const doc = buildReportPdf(jsPDF, input());
    const raw = doc.output();

    expect(addImage).toHaveBeenCalledTimes(2);
    // jsPDF escapa los paréntesis y codifica las tildes: se buscan textos simples
    for (const text of ['Reservas \\(24h\\)', 'Tasa Aprobacion', '88', 'Reservas por hora', 'Tiempo de ciclo',
      'Microscopio optico Zeiss', 'Recursos m', 'Devuelta', '83%', 'Total', '179', 'gina 1 de']) {
      expect(raw).withContext(text).toContain(text);
    }
  });

  it('muestra el período filtrado en el encabezado', () => {
    const raw = buildReportPdf(jsPDF, input({ period: 'Ultimos 7 dias \u002805-12-2026 al 11-12-2026\u0029' })).output();
    expect(raw).toContain('05-12-2026 al 11-12-2026');
    expect(raw).toContain('Ultimos 7 dias');
  });

  it('sin período no agrega la línea', () => {
    expect(buildReportPdf(jsPDF, input()).output()).not.toContain('odo:');
  });

  it('la distribución de estados lleva leyenda con cantidad y porcentaje, y el % en la dona', () => {
    const raw = buildReportPdf(jsPDF, input({
      statusDistribution: [
        { label: 'Devuelta', value: 150, color: '#9ca3af' },
        { label: 'Aprobada', value: 45, color: '#5cb85c' },
        { label: 'Solicitada', value: 5, color: '#fbbf24' },
      ],
    })).output();
    // 75 % / 22,5 % / 2,5 %: en la leyenda y, los que caben, también sobre la dona
    expect(raw.split('(75%)').length - 1).toBe(2);
    expect(raw.split('(22,5%)').length - 1).toBe(0); // >= 10 % se redondea
    expect(raw.split('(23%)').length - 1).toBe(2);
    expect(raw.split('(2,5%)').length - 1).toBe(1); // < 5 %: solo en la leyenda
    expect(raw).toContain('(100%)');
    expect(raw).toContain('(reservas)');
  });

  it('agrega páginas cuando el contenido no cabe y numera todas', () => {
    const charts = Array.from({ length: 6 }, (_, i) => ({ title: `Grafico ${i}`, image: tinyPng(), aspect: 2 }));
    const doc = buildReportPdf(jsPDF, input({ charts }));
    const pages = doc.getNumberOfPages();
    expect(pages).toBeGreaterThan(1);
    expect(doc.output()).toContain(`gina ${pages} de ${pages}`);
  });

  it('sin datos no falla y lo indica', () => {
    const raw = buildReportPdf(jsPDF, input({ charts: [], topResources: [], statusDistribution: [] })).output();
    expect(raw).toContain('Sin datos');
    expect(raw).toContain('Sin reservas');
  });
});
