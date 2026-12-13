//PARA TESTING
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { AuditPageComponent } from './audit-page.component';
import { DataService } from '../services/data.service';
import { AuditEvent, EventType } from '../models';
import { provideAuthRoles } from '../../testing/auth-testing';
import { presetRange } from '../shared/report-range';

const event = (id: string, tipo: EventType, extra: Partial<AuditEvent> = {}): AuditEvent => ({
  id,
  reservaId: `RES-${id}`,
  tipo,
  usuario: 'ana@duocuc.cl',
  rol: 'ESTUDIANTE',
  lab: 'Laboratorio A102',
  timestamp: '2026-11-23 10:15:00',
  ip: '10.0.0.1',
  traceId: `trace-${id}`,
  detalle: `Detalle ${id}`,
  ...extra,
});

describe('AuditPageComponent', () => {
  let fixture: ComponentFixture<AuditPageComponent>;
  let data: DataService;
  let comp: AuditPageComponent;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';

  function create(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [AuditPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(), provideAuthRoles(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      ],
    });
    data = TestBed.inject(DataService);
    spyOn(data, 'loadAuditEvents');
    data.auditEvents.set([
      event('1', 'CREADA', { lab: 'Laboratorio B204' }),
      event('2', 'APROBADA', { usuario: 'luis@duocuc.cl' }),
      event('3', 'APROBADA'),
    ]);
    fixture = TestBed.createComponent(AuditPageComponent);
    comp = fixture.componentInstance;
    fixture.detectChanges();
  }

  const showEvents = () => {
    comp.view.set('events');
    fixture.detectChanges();
  };

  it('muestra el timeline completo y el conteo por tipo de evento', () => {
    create();
    expect(text()).toContain('3 eventos');
    expect(comp.countByType('APROBADA')).toBe(2);
    expect(comp.countByType('CANCELADA')).toBe(0);
  });

  it('el buscador filtra por reserva, usuario o laboratorio', () => {
    create();
    comp.search.set('luis');
    expect(comp.filtered().map((e) => e.id)).toEqual(['2']);
    comp.search.set('b204');
    expect(comp.filtered().map((e) => e.id)).toEqual(['1']);
    comp.search.set('res-3');
    expect(comp.filtered().map((e) => e.id)).toEqual(['3']);
  });

  it('el buscador global del header pre-carga el filtro con ?q=', () => {
    create({ q: 'luis' });
    expect(comp.search()).toBe('luis');
    expect(text()).toContain('1 eventos');
  });

  it('las tarjetas por tipo activan y desactivan el filtro', () => {
    create();
    comp.toggleTypeFilter('APROBADA');
    expect(comp.filtered().length).toBe(2);
    comp.toggleTypeFilter('APROBADA');
    expect(comp.filterType()).toBe('ALL');
    comp.onTypeChange('CREADA');
    expect(comp.filtered().map((e) => e.id)).toEqual(['1']);
    comp.onTypeChange('ALL');
    expect(comp.filtered().length).toBe(3);
  });

  it('al hacer clic en un evento muestra su detalle (trace ID, IP) y al volver a hacer clic lo oculta', () => {
    create();
    showEvents();
    const firstRow = () => root().querySelector<HTMLButtonElement>('[data-event]')!;
    firstRow().click();
    fixture.detectChanges();
    expect(text()).toContain('trace-1');
    expect(text()).toContain('10.0.0.1');

    firstRow().click();
    fixture.detectChanges();
    expect(text()).not.toContain('trace-1');
  });

  it('mensaje distinto si no hay eventos o si el filtro no coincide', () => {
    create();
    comp.search.set('zzz');
    fixture.detectChanges();
    expect(text()).toContain('No hay eventos que coincidan con los filtros');

    data.auditEvents.set([]);
    fixture.detectChanges();
    expect(text()).toContain('Aún no hay eventos de auditoría registrados');
  });

  it('si el servicio de auditoría no responde lo avisa (y no muestra datos inventados)', () => {
    create();
    data.auditEvents.set([]);
    data.auditUnavailable.set(true);
    fixture.detectChanges();

    expect(text()).toContain('Servicio de auditoría no disponible');
    expect(text()).toContain('Por seguridad no se muestran datos de demostración');
    expect(text()).not.toContain('Servicio de auditoría conectado');
  });

  it('"Aplicar" consulta al servidor con el rango de fechas', () => {
    create();
    comp.onFromDate('2026-11-01');
    comp.onToDate('2026-11-20');
    comp.applyFilters();
    expect(data.loadAuditEvents).toHaveBeenCalledWith({ from: '2026-11-01', to: '2026-11-20' });
  });

  it('las fechas se realinean si el inicio queda después del fin (o al revés)', () => {
    create();
    comp.onToDate('2026-11-10');
    comp.onFromDate('2026-11-15');
    expect(comp.to()).toBe('2026-11-15');

    comp.onToDate('2026-11-01');
    expect(comp.from()).toBe('2026-11-01');
  });

  it('"Limpiar" borra texto y tipo y vuelve a los últimos 7 días', () => {
    create();
    comp.search.set('x');
    comp.filterType.set('CREADA');
    comp.onFromDate('2026-11-01');
    comp.clearFilters();

    const week = presetRange('7d');
    expect([comp.search(), comp.filterType(), comp.from(), comp.to()]).toEqual(['', 'ALL', week.from, week.to]);
    expect(data.loadAuditEvents).toHaveBeenCalledWith({ from: week.from, to: week.to });
  });

  describe('período', () => {
    it('al entrar pide los últimos 7 días y "Todo" consulta sin fechas', () => {
      create();
      const { from, to } = presetRange('7d');
      expect(data.loadAuditEvents).toHaveBeenCalledWith({ from, to });
      expect(text()).toContain('Últimos 7 días');

      comp.applyPreset('all');
      fixture.detectChanges();
      expect(data.loadAuditEvents).toHaveBeenCalledWith({});
      expect(text()).toContain('Todo el historial');
    });

    it('viniendo del buscador global busca en todo el historial', () => {
      create({ q: 'luis' });
      expect(comp.preset()).toBe('all');
    });

    it('rechaza un período personalizado vacío o en el futuro', () => {
      create();
      comp.applyPreset('all');
      comp.applyFilters();
      expect(comp.dateError()).toBe('Indica al menos una fecha.');
      comp.onFromDate('2999-01-01');
      comp.onToDate('2999-01-02');
      comp.applyFilters();
      expect(comp.dateError()).toContain('futuro');
    });
  });

  describe('vista por reserva y paginación', () => {
    const history = () => [
      event('10', 'DEVUELTA', { reservaId: '#1', timestamp: '2026-11-23 12:00:00', detalle: 'Devuelta · Microscopio' }),
      event('11', 'CREADA', { reservaId: '#1', timestamp: '2026-11-23 09:00:00', detalle: 'Reserva creada · Microscopio' }),
      event('12', 'CANCELADA', { reservaId: '#2', timestamp: '2026-11-23 13:00:00', detalle: 'Cancelada · Impresora 3D' }),
      event('13', 'APROBADA', { reservaId: '#2', timestamp: '2026-11-23 11:00:00', detalle: 'Aprobada · Impresora 3D' }),
    ];

    it('muestra una fila por reserva, la más reciente primero, con su estado y avance', () => {
      create();
      data.auditEvents.set(history());
      fixture.detectChanges();

      expect(comp.groups().map((g) => [g.reservaId, g.recurso, g.estado, g.pasos, g.events.length])).toEqual([
        ['#2', 'Impresora 3D', 'CANCELADA', 2, 2],
        ['#1', 'Microscopio', 'DEVUELTA', 5, 2],
      ]);
      expect(root().querySelectorAll('[data-group]').length).toBe(2);
      expect(text()).toContain('2 reservas');
      expect(root().querySelectorAll('[data-event]').length).toBe(0);
    });

    it('al abrir una reserva muestra sus eventos en orden cronológico', () => {
      create();
      data.auditEvents.set(history());
      fixture.detectChanges();
      root().querySelector<HTMLButtonElement>('[data-group] button')!.click();
      fixture.detectChanges();

      const rows = Array.from(root().querySelectorAll('[data-event]')).map((r) => r.textContent ?? '');
      expect(rows.length).toBe(2);
      expect(rows[0]).toContain('APROBADA');
      expect(rows[1]).toContain('CANCELADA');
    });

    it('el filtro por tipo deja las reservas que tuvieron ese evento', () => {
      create();
      data.auditEvents.set(history());
      comp.toggleTypeFilter('APROBADA');
      expect(comp.groups().map((g) => g.reservaId)).toEqual(['#2']);
      expect(comp.exportRows().length).toBe(2);
    });

    it('pagina de a 10 y vuelve a la página 1 al filtrar', () => {
      create();
      data.auditEvents.set(Array.from({ length: 23 }, (_, i) => event(`${i + 100}`, 'CREADA')));
      fixture.detectChanges();
      expect(root().querySelectorAll('[data-group]').length).toBe(10);
      expect(text()).toContain('1–10 de 23');

      comp.goToPage(3);
      fixture.detectChanges();
      expect(root().querySelectorAll('[data-group]').length).toBe(3);

      comp.search.set('RES-10');
      expect(comp.currentPage()).toBe(1);
    });

    it('avisa cuando llegan tantos eventos como el máximo', () => {
      create();
      expect(text()).not.toContain('más eventos de los que se pueden cargar');
      data.auditEvents.set(Array.from({ length: 1000 }, (_, i) => event(`${i}`, 'CREADA')));
      fixture.detectChanges();
      expect(text()).toContain('más eventos de los que se pueden cargar');
    });
  });

  describe('exportar', () => {
    it('el CSV lleva todos los eventos filtrados, no solo la página', async () => {
      create();
      data.auditEvents.set(Array.from({ length: 23 }, (_, i) => event(`${i + 100}`, 'CREADA')));
      fixture.detectChanges();
      const download = spyOn(comp, 'download');
      root().querySelector<HTMLButtonElement>('[data-export=csv]')!.click();

      const [blob, name] = download.calls.mostRecent().args;
      expect(name).toMatch(/^auditoria-campuslab-.+\.csv$/);
      expect((await blob.text()).split('\r\n').length).toBe(24); // cabecera + 23
    });

    it('el PDF se descarga con extensión pdf', async () => {
      create();
      const download = spyOn(comp, 'download');
      await comp.exportPdf();
      const [blob, name] = download.calls.mostRecent().args;
      expect(name.endsWith('.pdf')).toBeTrue();
      expect(blob.size).toBeGreaterThan(1000);
    });

    it('sin eventos los botones quedan deshabilitados', () => {
      create();
      data.auditEvents.set([]);
      fixture.detectChanges();
      expect(root().querySelector<HTMLButtonElement>('[data-export=csv]')!.disabled).toBeTrue();
      expect(root().querySelector<HTMLButtonElement>('[data-export=pdf]')!.disabled).toBeTrue();
    });
  });
});
