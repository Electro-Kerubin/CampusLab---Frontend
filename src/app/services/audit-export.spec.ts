import { jsPDF } from 'jspdf';
import { buildAuditCsv, buildAuditPdf } from './audit-export';
import { AuditEvent } from '../models';

const event: AuditEvent = {
  id: 'EVT-1',
  reservaId: '#7',
  tipo: 'EN_PREPARACION',
  usuario: '=HYPERLINK("x")',
  rol: 'Estudiante',
  lab: 'Laboratorio "A"; piso 2',
  timestamp: '2026-12-11 09:14:03',
  ip: '10.0.0.1',
  traceId: 't-1',
  detalle: 'En preparación · Osciloscopio',
};

describe('buildAuditCsv', () => {
  it('usa ";" y BOM, y escapa comillas', () => {
    const csv = buildAuditCsv([event]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"Fecha y hora";"Reserva";"Evento"');
    expect(csv).toContain('"Laboratorio ""A""; piso 2"');
    expect(csv).toContain('"Osciloscopio"');
    expect(csv).toContain('"EN PREPARACION"');
  });

  it('neutraliza textos que Excel ejecutaría como fórmula', () => {
    expect(buildAuditCsv([event])).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('buildAuditPdf', () => {
  const input = (n: number, filters = '') => ({
    events: Array.from({ length: n }, () => ({ ...event, detalle: 'x · ' + 'Nombre de recurso muy largo '.repeat(5), usuario: '' })),
    period: '05-12-2026 al 11-12-2026',
    filters,
    generatedAt: new Date(2026, 11, 12, 10, 0),
  });

  it('repite la tabla en varias páginas y las numera', () => {
    const doc = buildAuditPdf(jsPDF, input(80, 'Evento: CREADA'));
    const pages = doc.getNumberOfPages();
    expect(pages).toBeGreaterThan(1);
    const raw = doc.output();
    expect(raw).toContain(`gina ${pages} de ${pages}`);
    expect(raw).toContain('Evento: CREADA');
    expect(raw).toContain('80 eventos');
  });

  it('sin filtros solo indica el período', () => {
    const raw = buildAuditPdf(jsPDF, input(1)).output();
    expect(raw).toContain('05-12-2026 al 11-12-2026');
    expect(raw).not.toContain('Evento: CREADA');
  });
});
