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
