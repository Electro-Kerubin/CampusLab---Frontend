import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, catchError, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { SCREEN_ROLES } from './permissions';
import {
  Booking,
  Lab,
  CatalogResource,
  Category,
  LabRequest,
  CreateResourceRequest,
  StockAdjustRequest,
  StockMovement,
  AuditEvent,
  CreateBookingRequest,
  UpdateBookingStatusRequest,
  EquipmentStatusSummary,
  BookingHourlyMetric,
  CycleTime,
  ResourceUsageMetric,
  DlqStatus,
  StatusDistribution,
  STATUS_COLORS,
  WorkflowStep,
  BookingStatus,
  ALL_STATUSES,
} from '../models';
import {
  HOURLY_MAX_DAYS,
  ReportRange,
  daysOf,
  isInRange,
  presetRange,
  rangeDays,
  toIsoDate,
} from '../shared/report-range';

/** Máximo de eventos que ms-audit entrega en una consulta (sin pedirlo, el BFF solo trae 200). */
export const AUDIT_LIMIT = 1000;

@Injectable({ providedIn: 'root' })
export class DataService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private readonly api = environment.apiUrl;

  readonly bookings = signal<Booking[]>([]);
  readonly labs = signal<Lab[]>([]);
  readonly resources = signal<CatalogResource[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly auditEvents = signal<AuditEvent[]>([]);
  readonly auditUnavailable = signal(false);
  private auditRequest = 0;
  readonly equipmentStatus = signal<EquipmentStatusSummary[]>([]);
  /**
   * Rango de fechas de Reportería. Las tres consultas a ms-campuslab-report (kpis, top-resources y cycle-time) se
   * piden con ?from&to, y la distribución de estados y las tasas usan las reservas creadas en el rango.
   */
  readonly reportRange = signal<ReportRange>(presetRange('7d'));
  /** GET /api/report/kpis (ms-campuslab-report) — reservas solicitadas por laboratorio y hora en el rango. */
  readonly hourlyMetrics = signal<BookingHourlyMetric[]>([]);
  /** GET /api/report/cycle-time (ms-campuslab-report) — tiempo de ciclo en el rango (tópico Kafka audit.timeline). null = aún no cargó. */
  readonly cycleTime = signal<CycleTime | null>(null);
  /** GET /api/report/top-resources (ms-campuslab-report) — uso de recursos en el rango. */
  readonly resourceUsage = signal<ResourceUsageMetric[]>([]);
  readonly dlqStatus = signal<DlqStatus | null>(null);

  readonly loading = signal(false);
  readonly usingFallback = signal(false);

  constructor() {
    this.reloadAll();
  }

  reloadAll(): void {
    this.loading.set(true);
    this.loadBookings();
    this.loadLabs();
    this.loadResources();
    this.loadCategories();
    this.loadAuditEvents();
    this.loadEquipmentStatus();
    this.loadHourlyMetrics();
    this.loadCycleTime();
    this.loadResourceUsage();
  }

  refreshBookings(): void {
    this.loadBookings();
    this.loadAuditEvents();
  }

  loadBookings(status?: BookingStatus): void {
    const params = status ? `?status=${encodeURIComponent(status)}` : '';
    this.http
      .get<Booking[]>(`${this.api}/bookings${params}`)
      .pipe(catchError(() => this.fallback('bookings', SEED_BOOKINGS)))
      .subscribe((data) => {
        this.bookings.set(data);
        this.loading.set(false);
      });
  }

  /** Una reserva recién leída del servidor (pantalla de escaneo). */
  getBooking(id: number): Observable<Booking> {
    return this.http.get<Booking>(`${this.api}/bookings/${id}`);
  }

  createBooking(payload: CreateBookingRequest): Observable<Booking> {
    return this.http.post<Booking>(`${this.api}/bookings`, payload).pipe(
      tap((created) => this.bookings.update((cur) => [created, ...cur]))
    );
  }

  updateBookingStatus(id: number, status: BookingStatus): Observable<Booking> {
    const body: UpdateBookingStatusRequest = { status };
    return this.http
      .put<Booking>(`${this.api}/bookings/${id}/status`, body)
      .pipe(
        tap((updated) => {
          this.bookings.update((cur) => cur.map((b) => (b.id === id ? updated : b)));
          this.loadResources();
        })
      );
  }

  loadLabs(): void {
    this.http
      .get<Lab[]>(`${this.api}/catalog/labs`)
      .pipe(catchError(() => this.fallback('catalog/labs', SEED_LABS)))
      .subscribe((data) => this.labs.set(data));
  }

  createLab(payload: LabRequest): Observable<Lab> {
    return this.http
      .post<Lab>(`${this.api}/catalog/labs`, payload)
      .pipe(tap((created) => this.labs.update((cur) => [created, ...cur])));
  }

  loadResources(labId?: number): void {
    const params = labId ? `?labId=${labId}` : '';
    this.http
      .get<CatalogResource[]>(`${this.api}/catalog/resources${params}`)
      .pipe(catchError(() => this.fallback('catalog/resources', SEED_RESOURCES)))
      .subscribe((data) => this.resources.set(data));
  }

  createResource(payload: CreateResourceRequest): Observable<CatalogResource> {
    return this.http
      .post<CatalogResource>(`${this.api}/catalog/resources`, payload)
      .pipe(tap((created) => this.resources.update((cur) => [created, ...cur])));
  }

  stockMovements(id: number): Observable<StockMovement[]> {
    return this.http.get<StockMovement[]>(`${this.api}/catalog/resources/${id}/movements`);
  }

  adjustStock(id: number, payload: StockAdjustRequest): Observable<CatalogResource> {
    return this.http
      .put<CatalogResource>(`${this.api}/catalog/resources/${id}/stock`, payload)
      .pipe(
        tap((updated) =>
          this.resources.update((cur) => cur.map((r) => (r.id === id ? updated : r)))
        )
      );
  }

  loadCategories(): void {
    this.http
      .get<Category[]>(`${this.api}/catalog/categories`)
      .pipe(catchError(() => this.fallback('catalog/categories', SEED_CATEGORIES)))
      .subscribe((data) => this.categories.set(data));
  }

  readonly equipment = computed(() => this.resources().filter((r) => r.resourceType === 'EQUIPO'));

  readonly supplies = computed(() => this.resources().filter((r) => r.resourceType === 'INSUMO'));

  loadAuditEvents(filters?: { tipo?: string; userId?: string; from?: string; to?: string }): void {
    // El backend responde 403 a los demás roles, así que ni siquiera se pide
    if (!this.auth.hasAnyRole(...SCREEN_ROLES.audit)) return;
    const qs = new URLSearchParams(
      Object.fromEntries(
        Object.entries({ ...filters, limit: String(AUDIT_LIMIT) }).filter(([, v]) => !!v)
      ) as Record<string, string>
    ).toString();
    const suffix = `?${qs}`;
    // Solo vale la última consulta: la carga inicial sin fechas no debe pisar el período que pide la pantalla
    const request = ++this.auditRequest;
    this.auditUnavailable.set(false);
    this.http
      .get<AuditEvent[]>(`${this.api}/audit${suffix}`)
      .pipe(
        catchError((err) => {
          console.error('[CampusLab] No se pudo cargar la auditoría:', err);
          if (request === this.auditRequest) this.auditUnavailable.set(true);
          return of<AuditEvent[]>([]);
        })
      )
      .subscribe((data) => {
        if (request === this.auditRequest) this.auditEvents.set(data);
      });
  }

  loadEquipmentStatus(): void {
    this.http
      .get<EquipmentStatusSummary[]>(`${this.api}/report/equipment-status`)
      .pipe(catchError(() => this.fallback('report/equipment-status', SEED_EQUIPMENT_STATUS)))
      .subscribe((data) => this.equipmentStatus.set(data));
  }

  /** Cambia el rango de Reportería y vuelve a pedir las métricas de ms-campuslab-report. */
  setReportRange(range: ReportRange): void {
    this.reportRange.set(range);
    this.loadHourlyMetrics();
    this.loadCycleTime();
    this.loadResourceUsage();
  }

  /** ?from&to del rango actual. Junto con el rango se devuelve para descartar respuestas de un rango anterior. */
  private reportQuery(): { range: ReportRange; params: { from: string; to: string } } {
    const range = this.reportRange();
    return { range, params: { from: range.from, to: range.to } };
  }

  loadHourlyMetrics(): void {
    const { range, params } = this.reportQuery();
    this.http
      .get<BookingHourlyMetric[]>(`${this.api}/report/kpis`, { params })
      .pipe(catchError(() => this.fallback('report/kpis', [])))
      .subscribe((data) => {
        if (this.reportRange() === range) this.hourlyMetrics.set(data.map(normalizeHourlyMetric));
      });
  }

  /**
   * Tiempo de ciclo del rango desde ms-campuslab-report, calculado con el tópico Kafka audit.timeline.
   * Como los demás KPIs de Kafka, si falla NO cae en datos semilla: queda en null y la tarjeta muestra 0.
   */
  loadCycleTime(): void {
    const { range, params } = this.reportQuery();
    this.http
      .get<CycleTime>(`${this.api}/report/cycle-time`, { params })
      .pipe(catchError(() => this.fallback<CycleTime | null>('report/cycle-time', null)))
      .subscribe((data) => {
        if (this.reportRange() === range) this.cycleTime.set(data);
      });
  }

  /** Uso de recursos del rango desde ms-campuslab-report. Mismo caso que arriba. */
  loadResourceUsage(): void {
    const { range, params } = this.reportQuery();
    this.http
      .get<ResourceUsageMetric[]>(`${this.api}/report/top-resources`, { params })
      .pipe(catchError(() => this.fallback('report/top-resources', [])))
      .subscribe((data) => {
        if (this.reportRange() === range) this.resourceUsage.set(data);
      });
  }

  loadDlqStatus(): void {
    this.http
      .get<DlqStatus>(`${this.api}/notify/dlq`)
      .pipe(catchError(() => of(null)))
      .subscribe((data) => this.dlqStatus.set(data));
  }

  /**
   * Top 10 de recursos del rango. ms-report entrega una fila por recurso y DÍA, así que se suman por recurso:
   * si no, un mismo recurso aparecía varias veces en el ranking.
   */
  readonly topResourcesView = computed(() => {
    const resourcesById = new Map(this.resources().map((r) => [r.id, r]));
    const totals = new Map<number, number>();
    for (const u of this.resourceUsage()) {
      totals.set(u.resourceId, (totals.get(u.resourceId) ?? 0) + u.usageCount);
    }
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([resourceId, usos]) => ({
        name: resourcesById.get(resourceId)?.name ?? `Recurso #${resourceId}`,
        usos,
      }));
  });

  /**
   * Serie de los gráficos de Reportería: reservas solicitadas y ciclo promedio de TODOS los laboratorios, por hora si
   * el rango es corto (hasta {@link HOURLY_MAX_DAYS} días) o por día si es más largo. Incluye las horas o días sin
   * reservas (en 0) para que el eje muestre el rango completo. ms-report entrega una fila por laboratorio y hora.
   */
  readonly reportSeries = computed(() => {
    const range = this.reportRange();
    const days = rangeDays(range);
    const granularity: 'hour' | 'day' = days <= HOURLY_MAX_DAYS ? 'hour' : 'day';
    const pad = (n: number) => String(n).padStart(2, '0');
    const keyOf = (d: Date) => (granularity === 'hour' ? `${toIsoDate(d)}T${pad(d.getHours())}` : toIsoDate(d));

    const buckets = new Map<string, { bookings: number; cycles: number[] }>();
    for (const day of daysOf(range)) {
      if (granularity === 'hour') {
        for (let h = 0; h < 24; h++) buckets.set(`${day}T${pad(h)}`, { bookings: 0, cycles: [] });
      } else {
        buckets.set(day, { bookings: 0, cycles: [] });
      }
    }
    for (const m of this.hourlyMetrics()) {
      const d = new Date(m.bucketHour);
      if (isNaN(d.getTime())) continue;
      const acc = buckets.get(keyOf(d));
      if (!acc) continue; // fuera del rango
      acc.bookings += Number(m.bookingsCount) || 0;
      const cycle = toNumberOrNull(m.avgCycleMinutes);
      if (cycle != null) acc.cycles.push(cycle);
    }

    const label = (key: string) => {
      const [, month, day] = key.slice(0, 10).split('-');
      if (granularity === 'day') return `${day}-${month}`;
      const hour = `${key.slice(11)}:00`;
      return days > 1 ? `${day}-${month} ${hour}` : hour;
    };
    return {
      granularity,
      points: [...buckets.entries()].map(([key, { bookings, cycles }]) => ({
        key,
        label: label(key),
        bookingsCount: bookings,
        avgCycleMinutes: cycles.length ? Math.round(cycles.reduce((sum, c) => sum + c, 0) / cycles.length) : null,
      })),
    };
  });

  /** Reservas creadas dentro del rango de Reportería (para la distribución de estados y las tasas). */
  readonly reportBookings = computed(() => {
    const range = this.reportRange();
    return this.bookings().filter((b) => isInRange(b.createdAt, range));
  });

  readonly statusDistribution = computed<StatusDistribution[]>(() => {
    const bs = this.reportBookings();
    return ALL_STATUSES.map((s) => ({
      name: s,
      value: bs.filter((b) => b.status === s).length,
      color: STATUS_COLORS[s],
    })).filter((d) => d.value > 0);
  });

  /**
   * KPIs resumen para las 4 tarjetas de Reportería, todos del rango elegido. totalReservas y
   * tiempoCicloPromedio salen de ms-report (el ciclo es solicitud -> devolución, tópico Kafka audit.timeline);
   * tasaAprobacion y tasaCancelacion se calculan con las reservas de ms-campuslab-bookings creadas en el
   * rango (no hay ese cálculo en ms-report).
   */
  readonly reportKpis = computed(() => {
    const hourly = this.hourlyMetrics();
    const totalReservas = hourly.reduce((acc, m) => acc + m.bookingsCount, 0);
    const avgCycleMinutes = this.cycleTime()?.avgCycleMinutes;
    const tiempoCicloPromedio = avgCycleMinutes != null ? avgCycleMinutes / 60 : 0;

    const bs = this.reportBookings();
    const aprobadas = bs.filter((b) => b.status !== 'SOLICITADA' && b.status !== 'CANCELADA').length;
    const canceladas = bs.filter((b) => b.status === 'CANCELADA').length;

    return {
      totalReservas,
      tiempoCicloPromedio: Math.round(tiempoCicloPromedio * 10) / 10,
      tasaAprobacion: bs.length ? Math.round((aprobadas / bs.length) * 100) : 0,
      tasaCancelacion: bs.length ? Math.round((canceladas / bs.length) * 100) : 0,
    };
  });

  readonly workflowSteps = computed<WorkflowStep[]>(() => {
    const bs = this.bookings();
    const count = (s: BookingStatus) => bs.filter((b) => b.status === s).length;
    const activeStatuses: BookingStatus[] = ['SOLICITADA', 'APROBADA', 'EN_PREPARACION', 'EN_USO'];
    const current = activeStatuses
      .map((s) => ({ s, n: count(s) }))
      .sort((a, b) => b.n - a.n)[0]?.s;

    return ALL_STATUSES.filter((s) => s !== 'CANCELADA').map((s) => {
      const n = count(s);
      const isActive = s === current && n > 0;
      return {
        id: s,
        label: s.replace('_', ' '),
        desc: isActive
          ? `${n} reserva(s) en este estado ahora`
          : n > 0
            ? `${n} reserva(s) históricas`
            : 'Sin reservas en este estado',
        active: isActive,
        done: n > 0 && !isActive,
      };
    });
  });

  readonly activeBookingsCount = computed(
    () =>
      this.bookings().filter((b) =>
        ['APROBADA', 'EN_PREPARACION', 'EN_USO'].includes(b.status)
      ).length
  );

  readonly pendingApprovalsCount = computed(
    () => this.bookings().filter((b) => b.status === 'SOLICITADA').length
  );

  readonly equipmentOccupancy = computed(() => {
    const eq = this.equipment();
    if (eq.length === 0) return { pct: 0, inUse: 0 };
    const total = eq.reduce((acc, e) => acc + (e.quantityTotal ?? 0), 0);
    const used = eq.reduce((acc, e) => acc + ((e.quantityTotal ?? 0) - (e.quantityAvailable ?? 0)), 0);
    return { pct: total > 0 ? Math.round((used / total) * 100) : 0, inUse: used };
  });

  private fallback<T>(endpoint: string, seed: T): Observable<T> {
    console.warn(
      `[CampusLab] Backend no disponible para /${endpoint}. Usando datos de demostración.`
    );
    this.usingFallback.set(true);
    return of(seed);
  }
}

const SEED_BOOKINGS: Booking[] = [
  { id: 1, resourceId: 101, resourceNombre: 'Laboratorio A102', studentEmail: 'maria.gonzalez@duocuc.cl', purpose: 'Impresión 3D — proyecto final', startTime: '2026-09-11T09:00:00', endTime: '2026-09-11T11:00:00', status: 'EN_PREPARACION', createdAt: '2026-09-10T18:00:00', updatedAt: '2026-09-11T08:00:00' },
  { id: 2, resourceId: 204, resourceNombre: 'Laboratorio B204', studentEmail: 'carlos.ruiz@duocuc.cl', purpose: 'Microscopía electrónica — práctica', startTime: '2026-09-11T11:00:00', endTime: '2026-09-11T13:00:00', status: 'APROBADA', createdAt: '2026-09-10T12:00:00', updatedAt: '2026-09-10T12:30:00' },
  { id: 3, resourceId: 301, resourceNombre: 'Sala Cómputo C1', studentEmail: 'ana.torres@duocuc.cl', purpose: 'Renderizado de proyecto 3D', startTime: '2026-09-11T14:00:00', endTime: '2026-09-11T16:00:00', status: 'SOLICITADA', createdAt: '2026-09-11T09:00:00', updatedAt: '2026-09-11T09:00:00' },
  { id: 4, resourceId: 102, resourceNombre: 'Laboratorio A102', studentEmail: 'pedro.silva@duocuc.cl', purpose: 'Kit Arduino — prototipo IoT', startTime: '2026-09-10T10:00:00', endTime: '2026-09-10T12:00:00', status: 'EN_USO', createdAt: '2026-09-09T15:00:00', updatedAt: '2026-09-10T10:02:00' },
  { id: 5, resourceId: 401, resourceNombre: 'Laboratorio D301', studentEmail: 'laura.mendez@duocuc.cl', purpose: 'Osciloscopio — medición de señales', startTime: '2026-09-10T08:00:00', endTime: '2026-09-10T10:00:00', status: 'DEVUELTA', createdAt: '2026-09-09T14:00:00', updatedAt: '2026-09-10T10:05:00' },
  { id: 6, resourceId: 302, resourceNombre: 'Sala Cómputo C2', studentEmail: 'jorge.pinto@duocuc.cl', purpose: 'Renderizado de video', startTime: '2026-09-09T15:00:00', endTime: '2026-09-09T17:00:00', status: 'CANCELADA', createdAt: '2026-09-08T10:00:00', updatedAt: '2026-09-09T14:22:00' },
  { id: 7, resourceId: 205, resourceNombre: 'Laboratorio B204', studentEmail: 'sofia.reyes@duocuc.cl', purpose: 'Microscopía óptica — práctica', startTime: '2026-09-12T13:00:00', endTime: '2026-09-12T15:00:00', status: 'SOLICITADA', createdAt: '2026-09-12T07:58:00', updatedAt: '2026-09-12T07:58:00' },
  { id: 8, resourceId: 103, resourceNombre: 'Laboratorio A102', studentEmail: 'andres.vega@duocuc.cl', purpose: 'Impresión 3D — pieza de repuesto', startTime: '2026-09-12T16:00:00', endTime: '2026-09-12T18:00:00', status: 'APROBADA', createdAt: '2026-09-11T20:00:00', updatedAt: '2026-09-12T08:00:00' },
];

const SEED_LABS: Lab[] = [
  { id: 1, name: 'Laboratorio A102', location: 'Edificio A, Piso 1', capacity: 15, createdAt: '2026-01-10T08:00:00' },
  { id: 2, name: 'Laboratorio B204', location: 'Edificio B, Piso 2', capacity: 12, createdAt: '2026-01-10T08:00:00' },
  { id: 3, name: 'Sala Cómputo C1', location: 'Edificio C, Piso 1', capacity: 20, createdAt: '2026-01-10T08:00:00' },
  { id: 4, name: 'Laboratorio D301', location: 'Edificio D, Piso 3', capacity: 18, createdAt: '2026-01-10T08:00:00' },
  { id: 5, name: 'Laboratorio E105', location: 'Edificio E, Piso 1', capacity: 16, createdAt: '2026-01-10T08:00:00' },
];

const SEED_CATEGORIES: Category[] = [
  { id: 1, name: 'Equipos de laboratorio', description: 'Instrumental y equipos reutilizables asignados a un laboratorio', createdAt: '2026-01-10T08:00:00' },
  { id: 2, name: 'Insumos consumibles', description: 'Materiales de uso único o recargable (reactivos, guantes, etc.)', createdAt: '2026-01-10T08:00:00' },
  { id: 3, name: 'Salas', description: 'Espacios físicos reservables dentro de un laboratorio', createdAt: '2026-01-10T08:00:00' },
];

const SEED_RESOURCES: CatalogResource[] = [
  { id: 101, labId: 1, labName: 'Laboratorio A102', categoryId: 1, categoryName: 'Equipos de laboratorio', name: 'Impresora 3D Ultimaker S5', resourceType: 'EQUIPO', status: 'DISPONIBLE', quantityTotal: 3, quantityAvailable: 2, reorderThreshold: 1, brand: 'Ultimaker', model: 'S5', serialNumber: 'UM-S5-001', unitOfMeasure: null, createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 102, labId: 1, labName: 'Laboratorio A102', categoryId: 1, categoryName: 'Equipos de laboratorio', name: 'Impresora 3D Prusa MK4', resourceType: 'EQUIPO', status: 'EN_USO', quantityTotal: 3, quantityAvailable: 1, reorderThreshold: 1, brand: 'Prusa', model: 'MK4', serialNumber: 'PR-MK4-002', unitOfMeasure: null, createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 205, labId: 2, labName: 'Laboratorio B204', categoryId: 1, categoryName: 'Equipos de laboratorio', name: 'Microscopio Electrónico Zeiss', resourceType: 'EQUIPO', status: 'DISPONIBLE', quantityTotal: 2, quantityAvailable: 1, reorderThreshold: 1, brand: 'Zeiss', model: null, serialNumber: null, unitOfMeasure: null, createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 301, labId: 3, labName: 'Sala Cómputo C1', categoryId: 1, categoryName: 'Equipos de laboratorio', name: 'PC Workstation Dell Precision', resourceType: 'EQUIPO', status: 'DISPONIBLE', quantityTotal: 20, quantityAvailable: 14, reorderThreshold: 2, brand: 'Dell', model: 'Precision', serialNumber: null, unitOfMeasure: null, createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 401, labId: 4, labName: 'Laboratorio D301', categoryId: 1, categoryName: 'Equipos de laboratorio', name: 'Osciloscopio Digital Tektronix', resourceType: 'EQUIPO', status: 'MANTENIMIENTO', quantityTotal: 5, quantityAvailable: 0, reorderThreshold: 1, brand: 'Tektronix', model: null, serialNumber: null, unitOfMeasure: null, createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 103, labId: 1, labName: 'Laboratorio A102', categoryId: 2, categoryName: 'Insumos consumibles', name: 'Filamento PLA 1.75mm (blanco)', resourceType: 'INSUMO', status: 'DISPONIBLE', quantityTotal: null, quantityAvailable: 12, reorderThreshold: 5, brand: null, model: null, serialNumber: null, unitOfMeasure: 'kg', createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 104, labId: 1, labName: 'Laboratorio A102', categoryId: 2, categoryName: 'Insumos consumibles', name: 'Filamento PETG 1.75mm (negro)', resourceType: 'INSUMO', status: 'DISPONIBLE', quantityTotal: null, quantityAvailable: 4, reorderThreshold: 5, brand: null, model: null, serialNumber: null, unitOfMeasure: 'kg', createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 206, labId: 2, labName: 'Laboratorio B204', categoryId: 2, categoryName: 'Insumos consumibles', name: 'Portaobjetos de vidrio (100 uds)', resourceType: 'INSUMO', status: 'DISPONIBLE', quantityTotal: null, quantityAvailable: 8, reorderThreshold: 3, brand: null, model: null, serialNumber: null, unitOfMeasure: 'caja', createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
  { id: 501, labId: 5, labName: 'Laboratorio E105', categoryId: 2, categoryName: 'Insumos consumibles', name: 'Guantes de nitrilo (M)', resourceType: 'INSUMO', status: 'DISPONIBLE', quantityTotal: null, quantityAvailable: 2, reorderThreshold: 5, brand: null, model: null, serialNumber: null, unitOfMeasure: 'caja', createdAt: '2026-01-12T09:00:00', updatedAt: '2026-01-12T09:00:00' },
];

const SEED_EQUIPMENT_STATUS: EquipmentStatusSummary[] = [
  { name: 'Impresoras 3D', ocupado: 65, disponible: 25, mantenimiento: 10 },
  { name: 'Microscopios', ocupado: 40, disponible: 50, mantenimiento: 10 },
  { name: 'PCs Alta Gama', ocupado: 75, disponible: 15, mantenimiento: 10 },
];

/** Convierte a número lo que el backend pueda mandar como texto (p. ej. BigDecimal serializado como "826.30"). */
function toNumberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Asegura tipos numéricos en las métricas horarias. Si avgCycleMinutes llegara como texto, "0 + '826.30' + '1171.89'"
 * se concatenaría y el promedio diario daría NaN: el gráfico de ciclo quedaba vacío en los días con más de un valor.
 */
function normalizeHourlyMetric(m: BookingHourlyMetric): BookingHourlyMetric {
  return { ...m, bookingsCount: Number(m.bookingsCount) || 0, avgCycleMinutes: toNumberOrNull(m.avgCycleMinutes) };
}
