//PARA TESTING
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DataService } from './data.service';
import { environment } from '../../environments/environment';
import { Booking, BookingStatus, CatalogResource, Role } from '../models';
import { provideAuthRoles } from '../../testing/auth-testing';

const booking = (id: number, status: BookingStatus, extra: Partial<Booking> = {}): Booking => ({
  id,
  resourceId: 100 + id,
  resourceNombre: `Recurso ${id}`,
  studentEmail: `alumno${id}@duocuc.cl`,
  purpose: 'Práctica',
  startTime: '2026-11-30T10:00:00',
  endTime: '2026-11-30T11:00:00',
  status,
  createdAt: '2026-11-29T10:00:00',
  updatedAt: '2026-11-29T10:00:00',
  ...extra,
});

const resource = (id: number, extra: Partial<CatalogResource> = {}): CatalogResource => ({
  id,
  labId: 1,
  labName: 'Laboratorio A102',
  categoryId: 1,
  categoryName: 'Equipos',
  name: `Recurso ${id}`,
  resourceType: 'EQUIPO',
  status: 'DISPONIBLE',
  quantityTotal: 10,
  quantityAvailable: 10,
  reorderThreshold: 1,
  brand: null,
  model: null,
  serialNumber: null,
  unitOfMeasure: null,
  createdAt: '',
  updatedAt: '',
  ...extra,
});

const API = environment.apiUrl;
const serverError = { status: 500, statusText: 'Server Error' };

describe('DataService', () => {
  let service: DataService;
  let http: HttpTestingController;

  beforeEach(() => {
    spyOn(console, 'warn');
    spyOn(console, 'error');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideAuthRoles()],
    });
    service = TestBed.inject(DataService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const discardInitialLoads = () => http.match(() => true);

  it('al crearse carga todas las colecciones desde el backend', () => {
    const requests = http.match(() => true);
    const urls = requests.map((r) => r.request.url.replace(API, '').split('?')[0]);
    expect(urls.sort()).toEqual(
      [
        '/audit',
        '/bookings',
        '/catalog/categories',
        '/catalog/labs',
        '/catalog/resources',
        '/report/cycle-time',
        '/report/equipment-status',
        '/report/kpis',
        '/report/top-resources',
      ].sort()
    );
    expect(service.loading()).toBeTrue();
    // Las métricas de ms-report se piden con el rango por defecto (últimos 7 días)
    const { from, to } = service.reportRange();
    expect(service.reportRange().preset).toBe('7d');
    for (const r of requests.filter((r) => /report\/(kpis|top-resources|cycle-time)$/.test(r.request.url))) {
      expect(r.request.params.get('from')).toBe(from);
      expect(r.request.params.get('to')).toBe(to);
    }
  });

  describe('reservas (ms-campuslab-bookings)', () => {
    beforeEach(discardInitialLoads);

    it('GET /api/bookings guarda la respuesta y apaga el loading', () => {
      service.loadBookings();
      http.expectOne(`${API}/bookings`).flush([booking(1, 'SOLICITADA')]);

      expect(service.bookings().map((b) => b.id)).toEqual([1]);
      expect(service.loading()).toBeFalse();
      expect(service.usingFallback()).toBeFalse();
    });

    it('GET /api/bookings?status= cuando se filtra por estado', () => {
      service.loadBookings('APROBADA');
      const req = http.expectOne(`${API}/bookings?status=APROBADA`);
      expect(req.request.method).toBe('GET');
      req.flush([]);
    });

    it('POST /api/bookings envía el body del contrato y agrega la reserva al inicio', () => {
      service.bookings.set([booking(1, 'APROBADA')]);
      const payload = {
        resourceId: 1,
        purpose: 'Práctica 3',
        startTime: '2026-11-30T10:00:00',
        endTime: '2026-11-30T11:00:00',
      };
      service.createBooking(payload).subscribe();

      const req = http.expectOne(`${API}/bookings`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(booking(99, 'SOLICITADA'));

      expect(service.bookings().map((b) => b.id)).toEqual([99, 1]);
    });

    it('PUT /api/bookings/{id}/status reemplaza solo esa reserva y recarga el catálogo', () => {
      service.bookings.set([booking(7, 'SOLICITADA'), booking(8, 'SOLICITADA')]);
      service.updateBookingStatus(7, 'APROBADA').subscribe();

      const req = http.expectOne(`${API}/bookings/7/status`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ status: 'APROBADA' });
      req.flush(booking(7, 'APROBADA'));

      expect(service.bookings().map((b) => b.status)).toEqual(['APROBADA', 'SOLICITADA']);
      http.expectOne(`${API}/catalog/resources`).flush([]);
    });
  });

  describe('fallback a datos demo cuando el backend no responde', () => {
    beforeEach(discardInitialLoads);

    it('reservas: usa los datos semilla y marca usingFallback', () => {
      service.loadBookings();
      http.expectOne(`${API}/bookings`).flush('boom', serverError);

      expect(service.bookings().length).toBe(8);
      expect(service.bookings().every((b) => !!b.status && !!b.studentEmail)).toBeTrue();
      expect(service.usingFallback()).toBeTrue();
      expect(service.loading()).toBeFalse();
    });

    it('catálogo: labs, recursos y categorías caen a datos semilla', () => {
      service.loadLabs();
      service.loadResources();
      service.loadCategories();
      http.expectOne(`${API}/catalog/labs`).flush(null, serverError);
      http.expectOne(`${API}/catalog/resources`).flush(null, serverError);
      http.expectOne(`${API}/catalog/categories`).flush(null, serverError);

      expect(service.labs().length).toBe(5);
      expect(service.resources().length).toBe(9);
      expect(service.categories().length).toBe(3);
    });

    it('el estado de equipos cae a datos semilla', () => {
      service.loadEquipmentStatus();
      http.expectOne(`${API}/report/equipment-status`).flush(null, serverError);

      expect(service.equipmentStatus().map((e) => e.name)).toContain('Microscopios');
    });

    it('KPIs y top recursos NO inventan datos: quedan vacíos', () => {
      service.loadHourlyMetrics();
      service.loadResourceUsage();
      http.expectOne((r) => r.url === `${API}/report/kpis`).flush(null, serverError);
      http.expectOne((r) => r.url === `${API}/report/top-resources`).flush(null, serverError);

      expect(service.hourlyMetrics()).toEqual([]);
      expect(service.resourceUsage()).toEqual([]);
    });

    it('auditoría NUNCA usa datos de demostración: queda vacía y marcada como no disponible', () => {
      service.loadAuditEvents();
      http.expectOne(`${API}/audit?limit=1000`).flush(null, serverError);

      expect(service.auditEvents()).toEqual([]);
      expect(service.auditUnavailable()).toBeTrue();
      expect(service.usingFallback()).toBeFalse();
    });

    it('DLQ sin respuesta queda en null ("sin datos"), no en un "todo OK" inventado', () => {
      service.loadDlqStatus();
      http.expectOne(`${API}/notify/dlq`).flush(null, serverError);
      expect(service.dlqStatus()).toBeNull();
    });
  });

  describe('auditoría y catálogo', () => {
    beforeEach(discardInitialLoads);

    it('GET /api/audit envía solo los filtros con valor y limpia el aviso de error', () => {
      service.auditUnavailable.set(true);
      service.loadAuditEvents({ tipo: 'APROBADA', userId: '', from: '2026-11-01', to: undefined });

      const req = http.expectOne((r) => r.url.startsWith(`${API}/audit`));
      expect(req.request.urlWithParams).toBe(`${API}/audit?tipo=APROBADA&from=2026-11-01&limit=1000`);
      expect(service.auditUnavailable()).toBeFalse();
      req.flush([]);
    });

    it('GET /api/catalog/resources?labId= filtra por laboratorio', () => {
      service.loadResources(3);
      http.expectOne(`${API}/catalog/resources?labId=3`).flush([]);
    });

    it('POST /api/catalog/labs agrega el laboratorio creado', () => {
      service.createLab({ name: 'Lab Nuevo', capacity: 10 }).subscribe();
      const req = http.expectOne(`${API}/catalog/labs`);
      expect(req.request.method).toBe('POST');
      req.flush({ id: 9, name: 'Lab Nuevo', location: null, capacity: 10, createdAt: '' });
      expect(service.labs()[0].name).toBe('Lab Nuevo');
    });

    it('POST /api/catalog/resources agrega el recurso creado', () => {
      const payload = { labId: 1, categoryId: 2, name: 'Guantes', resourceType: 'INSUMO' as const, unitOfMeasure: 'caja' };
      service.createResource(payload).subscribe();
      const req = http.expectOne(`${API}/catalog/resources`);
      expect(req.request.body).toEqual(payload);
      req.flush(resource(50, { name: 'Guantes', resourceType: 'INSUMO' }));
      expect(service.supplies().map((r) => r.id)).toEqual([50]);
    });

    it('PUT /api/catalog/resources/{id}/stock reemplaza el recurso ajustado', () => {
      service.resources.set([resource(1), resource(2)]);
      service.adjustStock(2, { delta: -3 }).subscribe();

      const req = http.expectOne(`${API}/catalog/resources/2/stock`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ delta: -3 });
      req.flush(resource(2, { quantityAvailable: 7 }));

      expect(service.resources().find((r) => r.id === 2)?.quantityAvailable).toBe(7);
    });

    it('refreshBookings() recarga reservas y auditoría', () => {
      service.refreshBookings();
      http.expectOne(`${API}/bookings`).flush([]);
      http.expectOne(`${API}/audit?limit=1000`).flush([]);
    });
  });

  describe('estado derivado (computed)', () => {
    beforeEach(discardInitialLoads);

    it('equipment() y supplies() separan los recursos por tipo', () => {
      service.resources.set([
        resource(1, { resourceType: 'EQUIPO' }),
        resource(2, { resourceType: 'INSUMO' }),
        resource(3, { resourceType: 'SALA' }),
      ]);
      expect(service.equipment().map((r) => r.id)).toEqual([1]);
      expect(service.supplies().map((r) => r.id)).toEqual([2]);
    });

    it('KPIs del dashboard: activas (APROBADA/EN_PREPARACION/EN_USO) y pendientes (SOLICITADA)', () => {
      service.bookings.set([
        booking(1, 'APROBADA'),
        booking(2, 'EN_PREPARACION'),
        booking(3, 'EN_USO'),
        booking(4, 'SOLICITADA'),
        booking(5, 'DEVUELTA'),
        booking(6, 'CANCELADA'),
      ]);
      expect(service.activeBookingsCount()).toBe(3);
      expect(service.pendingApprovalsCount()).toBe(1);
    });

    it('equipmentOccupancy(): porcentaje de unidades en uso sobre el total de equipos', () => {
      service.resources.set([
        resource(1, { quantityTotal: 3, quantityAvailable: 1 }),
        resource(2, { quantityTotal: 5, quantityAvailable: 5 }),
        resource(3, { resourceType: 'INSUMO', quantityTotal: 100, quantityAvailable: 0 }),
      ]);
      expect(service.equipmentOccupancy()).toEqual({ pct: 25, inUse: 2 });
    });

    it('equipmentOccupancy() sin equipos o con total 0 es 0 %', () => {
      expect(service.equipmentOccupancy()).toEqual({ pct: 0, inUse: 0 });
      service.resources.set([resource(1, { quantityTotal: null, quantityAvailable: null })]);
      expect(service.equipmentOccupancy().pct).toBe(0);
    });

    it('statusDistribution(): cuenta por estado y omite los que no tienen reservas', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-11-01', to: '2026-11-30' });
      service.bookings.set([booking(1, 'APROBADA'), booking(2, 'APROBADA'), booking(3, 'CANCELADA')]);
      expect(service.statusDistribution()).toEqual([
        { name: 'APROBADA', value: 2, color: '#5cb85c' },
        { name: 'CANCELADA', value: 1, color: '#f87171' },
      ]);
    });

    it('reportKpis(): totales, ciclo promedio en horas y tasas de aprobación/cancelación', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-11-01', to: '2026-11-30' });
      service.hourlyMetrics.set([
        { labId: 1, bucketHour: '2026-11-23T10:00:00', bookingsCount: 3, avgCycleMinutes: 90 },
        { labId: 1, bucketHour: '2026-11-23T11:00:00', bookingsCount: 2, avgCycleMinutes: 30 },
        { labId: 1, bucketHour: '2026-11-23T12:00:00', bookingsCount: 1, avgCycleMinutes: null },
      ]);
      service.cycleTime.set({ days: 7, returned: 2, cancelled: 0, inProgress: 0, avgCycleMinutes: 60, maxCycleMinutes: 90 });
      service.bookings.set([
        booking(1, 'APROBADA'),
        booking(2, 'DEVUELTA'),
        booking(3, 'CANCELADA'),
        booking(4, 'SOLICITADA'),
      ]);

      expect(service.reportKpis()).toEqual({
        totalReservas: 6,
        tiempoCicloPromedio: 1,
        tasaAprobacion: 50,
        tasaCancelacion: 25,
      });
    });

    it('reportKpis() sin datos no divide por cero', () => {
      expect(service.reportKpis()).toEqual({
        totalReservas: 0,
        tiempoCicloPromedio: 0,
        tasaAprobacion: 0,
        tasaCancelacion: 0,
      });
    });

    it('topResourcesView(): ordena por uso y usa el nombre del catálogo (o "Recurso #id")', () => {
      service.resources.set([resource(101, { name: 'Impresora 3D' })]);
      service.resourceUsage.set([
        { resourceId: 101, periodStart: '', periodEnd: '', usageCount: 3, totalDurationMinutes: null },
        { resourceId: 999, periodStart: '', periodEnd: '', usageCount: 7, totalDurationMinutes: null },
      ]);
      expect(service.topResourcesView()).toEqual([
        { name: 'Recurso #999', usos: 7 },
        { name: 'Impresora 3D', usos: 3 },
      ]);
    });

    it('topResourcesView(): suma las filas diarias de un mismo recurso y deja solo el top 10', () => {
      service.resources.set([resource(101, { name: 'Impresora 3D' })]);
      const day = (resourceId: number, usageCount: number, d: string) =>
        ({ resourceId, periodStart: d, periodEnd: d, usageCount, totalDurationMinutes: null });
      service.resourceUsage.set([
        day(101, 3, '2026-12-08'),
        day(101, 6, '2026-12-09'),
        day(5, 8, '2026-12-09'),
        ...Array.from({ length: 12 }, (_, i) => day(200 + i, 1, '2026-12-09')),
      ]);
      const top = service.topResourcesView();
      expect(top.length).toBe(10);
      expect(top[0]).toEqual({ name: 'Impresora 3D', usos: 9 });
      expect(top[1]).toEqual({ name: 'Recurso #5', usos: 8 });
      expect(top.filter((r) => r.name === 'Impresora 3D').length).toBe(1);
    });

    it('reportSeries(): con un rango de un día va por hora, suma laboratorios y rellena las horas vacías', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-12-10', to: '2026-12-10' });
      service.hourlyMetrics.set([
        { labId: 2, bucketHour: '2026-12-10T15:00:00', bookingsCount: 1, avgCycleMinutes: null },
        { labId: 1, bucketHour: '2026-12-10T14:00:00', bookingsCount: 2, avgCycleMinutes: 100 },
        { labId: 2, bucketHour: '2026-12-10T14:00:00', bookingsCount: 3, avgCycleMinutes: 50 },
        { labId: 1, bucketHour: '2026-12-11T09:00:00', bookingsCount: 9, avgCycleMinutes: null }, // fuera del rango
      ]);
      const series = service.reportSeries();
      expect(series.granularity).toBe('hour');
      expect(series.points.length).toBe(24);
      expect(series.points[14]).toEqual({ key: '2026-12-10T14', label: '14:00', bookingsCount: 5, avgCycleMinutes: 75 });
      expect(series.points[15]).toEqual({ key: '2026-12-10T15', label: '15:00', bookingsCount: 1, avgCycleMinutes: null });
      expect(series.points.reduce((sum, p) => sum + p.bookingsCount, 0)).toBe(6);
    });

    it('reportSeries(): con dos días sigue por hora y la etiqueta lleva el día', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-12-09', to: '2026-12-10' });
      service.hourlyMetrics.set([{ labId: 1, bucketHour: '2026-12-10T08:00:00', bookingsCount: 4, avgCycleMinutes: null }]);
      const series = service.reportSeries();
      expect(series.granularity).toBe('hour');
      expect(series.points.length).toBe(48);
      expect(series.points[32]).toEqual(jasmine.objectContaining({ label: '10-12 08:00', bookingsCount: 4 }));
    });

    it('reportSeries(): con más de dos días agrupa por día', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' });
      service.hourlyMetrics.set([
        { labId: 1, bucketHour: '2026-12-02T09:00:00', bookingsCount: 2, avgCycleMinutes: 30 },
        { labId: 2, bucketHour: '2026-12-02T18:00:00', bookingsCount: 3, avgCycleMinutes: 90 },
        { labId: 1, bucketHour: '2026-12-07T23:00:00', bookingsCount: 1, avgCycleMinutes: null },
      ]);
      const series = service.reportSeries();
      expect(series.granularity).toBe('day');
      expect(series.points.map((p) => p.label)).toEqual(['01-12', '02-12', '03-12', '04-12', '05-12', '06-12', '07-12']);
      expect(series.points.map((p) => p.bookingsCount)).toEqual([0, 5, 0, 0, 0, 0, 1]);
      expect(series.points[1].avgCycleMinutes).toBe(60);
    });

    it('reportSeries(): promedia bien aunque el ciclo llegue como texto (antes se concatenaba y daba NaN)', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-12-01', to: '2026-12-03' });
      service.hourlyMetrics.set([
        { labId: 1, bucketHour: '2026-12-02T09:00:00', bookingsCount: 0, avgCycleMinutes: '826.30' as unknown as number },
        { labId: 2, bucketHour: '2026-12-02T18:00:00', bookingsCount: 1, avgCycleMinutes: '1171.89' as unknown as number },
      ]);
      expect(service.reportSeries().points[1].avgCycleMinutes).toBe(999);
    });

    it('loadHourlyMetrics() convierte a número el ciclo que llega como texto', () => {
      discardInitialLoads();
      service.loadHourlyMetrics();
      http.expectOne((r) => r.url === `${API}/report/kpis`).flush([
        { labId: 1, bucketHour: '2026-12-02T09:00:00Z', bookingsCount: 2, avgCycleMinutes: '826.30' },
        { labId: 1, bucketHour: '2026-12-02T10:00:00Z', bookingsCount: 1, avgCycleMinutes: null },
      ]);
      expect(service.hourlyMetrics().map((m) => m.avgCycleMinutes)).toEqual([826.3, null]);
    });

    it('statusDistribution() y las tasas solo cuentan las reservas creadas en el rango', () => {
      service.reportRange.set({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' });
      service.bookings.set([
        booking(1, 'APROBADA', { createdAt: '2026-12-01T00:30:00' }),
        booking(2, 'CANCELADA', { createdAt: '2026-12-07T23:59:00' }),
        booking(3, 'CANCELADA', { createdAt: '2026-11-30T23:59:00' }), // día anterior
        booking(4, 'APROBADA', { createdAt: '2026-12-08T00:00:00' }), // día siguiente
      ]);
      expect(service.reportBookings().map((b) => b.id)).toEqual([1, 2]);
      expect(service.statusDistribution().map((d) => [d.name, d.value])).toEqual([
        ['APROBADA', 1],
        ['CANCELADA', 1],
      ]);
      expect(service.reportKpis().tasaCancelacion).toBe(50);
    });

    it('setReportRange() vuelve a pedir las tres métricas de ms-report con from/to', () => {
      discardInitialLoads();
      service.setReportRange({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' });
      for (const path of ['kpis', 'top-resources', 'cycle-time']) {
        const req = http.expectOne((r) => r.url === `${API}/report/${path}`);
        expect(req.request.params.get('from')).toBe('2026-12-01');
        expect(req.request.params.get('to')).toBe('2026-12-07');
        req.flush(path === 'cycle-time' ? { days: 7, returned: 1, cancelled: 0, inProgress: 0, avgCycleMinutes: 30, maxCycleMinutes: 30 } : []);
      }
      expect(service.cycleTime()?.days).toBe(7);
    });

    it('descarta la respuesta de un rango anterior si el usuario ya eligió otro', () => {
      discardInitialLoads();
      service.setReportRange({ preset: 'custom', from: '2026-11-01', to: '2026-11-30' });
      const viejas = http.match((r) => r.url.includes('/report/'));
      service.setReportRange({ preset: 'custom', from: '2026-12-01', to: '2026-12-07' });
      const nuevas = http.match((r) => r.url.includes('/report/'));

      nuevas.find((r) => r.request.url.endsWith('/kpis'))!.flush([
        { labId: 1, bucketHour: '2026-12-02T10:00:00', bookingsCount: 2, avgCycleMinutes: null },
      ]);
      viejas.find((r) => r.request.url.endsWith('/kpis'))!.flush([
        { labId: 1, bucketHour: '2026-11-02T10:00:00', bookingsCount: 99, avgCycleMinutes: null },
      ]);
      expect(service.hourlyMetrics().map((m) => m.bookingsCount)).toEqual([2]);
      [...viejas, ...nuevas].filter((r) => !r.cancelled).forEach((r) => {
        if (!r.request.url.endsWith('/kpis')) r.flush(r.request.url.endsWith('/cycle-time') ? null : []);
      });
    });

    it('workflowSteps(): el estado activo es el que más reservas tiene ahora; CANCELADA no aparece', () => {
      service.bookings.set([
        booking(1, 'SOLICITADA'),
        booking(2, 'EN_USO'),
        booking(3, 'EN_USO'),
        booking(4, 'DEVUELTA'),
      ]);
      const steps = service.workflowSteps();

      expect(steps.map((s) => s.id)).toEqual(['SOLICITADA', 'APROBADA', 'EN_PREPARACION', 'EN_USO', 'DEVUELTA']);
      const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
      expect(byId['EN_USO'].active).toBeTrue();
      expect(byId['EN_USO'].desc).toBe('2 reserva(s) en este estado ahora');
      expect(byId['SOLICITADA'].done).toBeTrue();
      expect(byId['APROBADA'].desc).toBe('Sin reservas en este estado');
      expect(byId['EN_PREPARACION'].label).toBe('EN PREPARACION');
    });
  });
});

describe('DataService: la auditoría solo se pide con rol ADMIN o AUDITOR', () => {
  function auditRequests(roles: Role[]): number {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideAuthRoles(roles)],
    });
    const data = TestBed.inject(DataService);
    data.refreshBookings();
    return TestBed.inject(HttpTestingController).match((r) => r.url.startsWith(`${API}/audit`)).length;
  }

  it('ADMIN y AUDITOR la cargan al iniciar y al refrescar', () => {
    expect(auditRequests(['ADMIN'])).toBe(2);
    TestBed.resetTestingModule();
    expect(auditRequests(['AUDITOR'])).toBe(2);
  });

  it('ESTUDIANTE y TECNICO no la piden (el backend respondería 403)', () => {
    expect(auditRequests(['ESTUDIANTE'])).toBe(0);
    TestBed.resetTestingModule();
    expect(auditRequests(['TECNICO'])).toBe(0);
  });
});

