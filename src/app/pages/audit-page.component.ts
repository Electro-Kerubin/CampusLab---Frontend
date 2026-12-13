import { Component, inject, signal, computed, linkedSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AUDIT_LIMIT, DataService } from '../services/data.service';
import { ToastService } from '../services/toast.service';
import { buildAuditCsv, buildAuditPdf } from '../services/audit-export';
import { PaginatorComponent } from '../components/paginator.component';
import { AUDIT_FLOW, AuditGroup, groupByBooking } from '../shared/audit-groups';
import {
  RANGE_PRESETS,
  RangePreset,
  formatDay,
  presetRange,
  rangeDetail,
  toIsoDate,
  validateRange,
} from '../shared/report-range';
import { AuditEvent, EventType } from '../models';
import {
  LucideAngularModule,
  Search,
  Filter,
  CheckCircle,
  Clock,
  UserCheck,
  Package,
  RotateCcw,
  XCircle,
  ChevronRight,
  Download,
} from 'lucide-angular';
import { matchesText } from '../shared/text-search';

interface EventCfg {
  icon: typeof Clock;
  color: string;
  bg: string;
  text: string;
}

const EVENT_CONFIG: Record<EventType, EventCfg> = {
  CREADA: { icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-100', text: 'text-yellow-700' },
  APROBADA: { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-100', text: 'text-green-700' },
  EN_PREPARACION: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-100', text: 'text-blue-700' },
  EN_USO: { icon: UserCheck, color: 'text-cyan-600', bg: 'bg-cyan-100', text: 'text-cyan-700' },
  DEVUELTA: { icon: RotateCcw, color: 'text-gray-600', bg: 'bg-gray-100', text: 'text-gray-600' },
  CANCELADA: { icon: XCircle, color: 'text-red-600', bg: 'bg-red-100', text: 'text-red-700' },
  MODIFICADA: { icon: CheckCircle, color: 'text-orange-600', bg: 'bg-orange-100', text: 'text-orange-700' },
};

const EVENT_TYPES: EventType[] = [
  'CREADA',
  'APROBADA',
  'EN_PREPARACION',
  'EN_USO',
  'DEVUELTA',
  'CANCELADA',
];

@Component({
  selector: 'app-audit-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    PaginatorComponent,
  ],
  template: `
    <div class="p-4 sm:p-8">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Auditoría y Trazabilidad</h1>
        </div>
        @if (data.auditUnavailable()) {
          <div class="flex items-center gap-2 text-xs text-red-700 bg-red-50 px-3 py-2 rounded-lg">
            <div class="w-2 h-2 rounded-full bg-red-500"></div>
            Servicio de auditoría no disponible
          </div>
        } @else {
          <div class="flex items-center gap-2 text-xs text-gray-500 bg-gray-100 px-3 py-2 rounded-lg">
            <div class="w-2 h-2 rounded-full bg-[#5cb85c] animate-pulse"></div>
            Servicio de auditoría conectado
          </div>
        }
      </div>

      @if (data.auditUnavailable()) {
        <div class="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudo cargar el registro de auditoría. Por seguridad no se muestran datos de demostración:
          vuelve a elegir un período más tarde
          y verifica que tu usuario tenga rol ADMIN o AUDITOR.
        </div>
      }

      <!-- Período: se aplica al instante; "Personalizado" permite elegir las fechas -->
      <div class="bg-white border border-gray-200 rounded-xl p-3 shadow-sm space-y-3 mb-3" data-range-filter>
        <div class="flex flex-wrap items-center gap-2">
          @for (p of presets; track p.id) {
            <button type="button" (click)="applyPreset(p.id)" [attr.aria-pressed]="preset() === p.id" [class]="chipClass(preset() === p.id)">
              {{ p.label }}
            </button>
          }
          <button
            type="button"
            (click)="customOpen.set(!customOpen())"
            [attr.aria-pressed]="preset() === 'custom'"
            [attr.aria-expanded]="customOpen()"
            [class]="chipClass(preset() === 'custom' || customOpen())"
          >
            Personalizado
          </button>
          <span class="ml-auto text-xs text-gray-500">
            Período: <strong class="text-gray-700" data-range-detail>{{ periodDetail() }}</strong>
          </span>
        </div>

        @if (customOpen()) {
          <div class="flex flex-wrap items-end gap-3 border-t border-gray-100 pt-3" data-custom-range>
            <div class="flex flex-col gap-1">
              <label class="text-[11px] font-semibold text-gray-500">Fecha de inicio</label>
              <input type="date" [ngModel]="from()" (ngModelChange)="onFromDate($event)" [attr.max]="to() || todayISO" aria-label="Fecha de inicio" [class]="dateInputClass()" />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-[11px] font-semibold text-gray-500">Fecha de finalización</label>
              <input type="date" [ngModel]="to()" (ngModelChange)="onToDate($event)" [attr.min]="from()" [attr.max]="todayISO" aria-label="Fecha de finalización" [class]="dateInputClass()" />
            </div>
            <button type="button" (click)="applyFilters()" class="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-[#5cb85c] hover:bg-[#4cae4c]">
              <lucide-icon [img]="Filter" size="14" /> Aplicar
            </button>
            @if (dateError()) {
              <p class="w-full text-xs text-red-600" role="alert">{{ dateError() }}</p>
            }
          </div>
        }
      </div>

      <div class="flex flex-wrap gap-3 mb-5 items-center">
        <div class="relative flex-1 min-w-48 max-w-sm">
          <lucide-icon [img]="Search" size="14" class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            placeholder="Buscar por reserva, usuario, recurso o laboratorio..."
            class="w-full border border-gray-200 rounded-lg pl-11 pr-3 py-2 text-sm focus:outline-none focus:border-[#5cb85c] bg-white"
          />
        </div>
        <select
          [ngModel]="filterType()"
          (ngModelChange)="onTypeChange($event)"
          class="border border-gray-200 rounded-lg pl-3 pr-10 py-2 text-sm focus:outline-none focus:border-[#5cb85c] bg-white text-gray-600 cursor-pointer"
        >
          <option value="ALL">Todos los eventos</option>
          @for (t of eventTypes; track t) {
            <option [value]="t">{{ t }}</option>
          }
        </select>
        <button (click)="clearFilters()" class="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors bg-white" title="Limpia todos los filtros aplicados">
          <lucide-icon [img]="RotateCcw" size="14" /> Limpiar
        </button>
        <div class="flex gap-2 ml-auto">
          <button type="button" (click)="exportCsv()" [disabled]="!exportRows().length" data-export="csv" class="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 bg-white disabled:opacity-50 disabled:cursor-not-allowed">
            <lucide-icon [img]="Download" size="14" /> CSV
          </button>
          <button type="button" (click)="exportPdf()" [disabled]="!exportRows().length || exporting()" data-export="pdf" class="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 bg-white disabled:opacity-50 disabled:cursor-not-allowed">
            <lucide-icon [img]="Download" size="14" /> {{ exporting() ? 'Generando…' : 'PDF' }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-3 md:grid-cols-6 gap-3 mb-5">
        @for (tipo of eventTypes; track tipo) {
          <button
            (click)="toggleTypeFilter(tipo)"
            class="flex flex-col items-center gap-1 p-3 rounded-xl border text-xs font-semibold transition-all"
            [class]="filterType() === tipo
              ? eventBg(tipo) + ' border-current ' + eventText(tipo)
              : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'"
          >
            <lucide-icon [img]="eventIcon(tipo)" size="16"
                          [class]="filterType() === tipo ? eventColor(tipo) : 'text-gray-400'" />
            <span class="font-bold text-lg leading-none">{{ countByType(tipo) }}</span>
            <span class="text-[9px] uppercase text-center leading-tight">{{ tipo.replace('_', ' ') }}</span>
          </button>
        }
      </div>

      @if (truncated()) {
        <div class="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800" role="status">
          El período tiene más eventos de los que se pueden cargar: se muestran los {{ limit }} más recientes. Elige un período más corto para verlos todos.
        </div>
      }

      <div class="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div class="border-b border-gray-100 px-4 py-2 bg-gray-50 flex items-center justify-between flex-wrap gap-2">
          <div class="inline-flex rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Vista">
            <button type="button" (click)="view.set('bookings')" [attr.aria-pressed]="view() === 'bookings'" [class]="tabClass(view() === 'bookings')" data-view="bookings">Por reserva</button>
            <button type="button" (click)="view.set('events')" [attr.aria-pressed]="view() === 'events'" [class]="tabClass(view() === 'events')" data-view="events">Todos los eventos</button>
          </div>
          <span class="text-xs text-gray-400">
            @if (view() === 'bookings') { {{ groups().length }} reservas · }{{ exportRows().length }} eventos
          </span>
        </div>

        @if (view() === 'bookings') {
          @if (groups().length) {
            <div class="hidden md:grid grid-cols-[4.5rem_minmax(0,1fr)_14rem_9rem_4rem] gap-4 px-4 py-2 border-b border-gray-100 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              <span>Reserva</span><span>Recurso</span><span>Avance</span><span>Último cambio</span><span class="text-right">Eventos</span>
            </div>
          }
          <div class="divide-y divide-gray-100">
            @for (g of pagedGroups(); track g.reservaId) {
              <div data-group>
                <button
                  type="button"
                  class="w-full text-left px-4 py-3 grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] md:grid-cols-[4.5rem_minmax(0,1fr)_14rem_9rem_4rem] gap-4 items-center hover:bg-gray-50 transition-colors"
                  [attr.aria-expanded]="openGroup() === g.reservaId"
                  (click)="toggleGroup(g.reservaId)"
                >
                  <span class="font-mono text-xs text-gray-500">{{ g.reservaId }}</span>
                  <span class="min-w-0">
                    <span class="block text-xs font-medium text-gray-700 truncate" [title]="g.recurso">{{ g.recurso }}</span>
                    <span class="block text-[10px] text-gray-400 truncate" [title]="g.lab">{{ g.lab }}</span>
                  </span>
                  <span class="hidden md:flex items-center gap-2 min-w-0">
                    <span class="flex items-center gap-0.5 shrink-0" [attr.aria-label]="stepsLabel(g)">
                      @for (step of flow; track step; let i = $index) {
                        <span class="w-2 h-2 rounded-full" [class]="i < g.pasos ? 'bg-[#5cb85c]' : 'bg-gray-200'"></span>
                      }
                    </span>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full truncate" [class]="eventBg(g.estado) + ' ' + eventText(g.estado)">{{ g.estado.replace('_', ' ') }}</span>
                  </span>
                  <span class="hidden md:block">
                    <span class="block text-xs text-gray-600">{{ shortDate(g.ultimoCambio) }}</span>
                    <span class="block text-[10px] text-gray-400 truncate" [title]="g.usuario">{{ g.usuario }}</span>
                  </span>
                  <span class="flex items-center justify-end gap-1 text-xs text-gray-500">
                    {{ g.events.length }}
                    <lucide-icon [img]="ChevronRight" size="14" [class]="openGroup() === g.reservaId ? 'rotate-90 transition-transform' : 'transition-transform'" />
                  </span>
                </button>

                @if (openGroup() === g.reservaId) {
                  <div class="bg-gray-50/60 border-t border-gray-100 md:pl-16 divide-y divide-gray-100">
                    @for (ev of g.events; track ev.id) {
                      <ng-container *ngTemplateOutlet="eventRow; context: { $implicit: ev }" />
                    }
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <div class="divide-y divide-gray-100">
            @for (ev of pagedEvents(); track ev.id) {
              <ng-container *ngTemplateOutlet="eventRow; context: { $implicit: ev }" />
            }
          </div>
        }

        @if (filtered().length === 0) {
          <div class="py-12 text-center text-gray-400 text-sm">{{ data.auditEvents().length === 0 ? "Aún no hay eventos de auditoría registrados" : "No hay eventos que coincidan con los filtros" }}</div>
        } @else {
          <app-paginator
            [total]="totalRows()"
            [page]="currentPage()"
            [pageSize]="pageSize()"
            (pageChange)="goToPage($event)"
            (pageSizeChange)="pageSize.set($event)"
          />
        }
      </div>

      <ng-template #eventRow let-ev>
        <div class="hover:bg-gray-50 transition-colors">
          <button type="button" class="w-full text-left px-4 py-3 flex items-center gap-4" (click)="toggleExpanded(ev.id)" data-event>
            <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" [class]="eventBg(ev.tipo)">
              <lucide-icon [img]="eventIcon(ev.tipo)" size="14" [class]="eventColor(ev.tipo)" />
            </div>

            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-mono text-xs text-gray-400">{{ ev.reservaId }}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" [class]="eventBg(ev.tipo) + ' ' + eventText(ev.tipo)">{{ ev.tipo }}</span>
                <span class="text-xs text-gray-600 font-medium">{{ ev.lab }}</span>
              </div>
              <p class="text-xs text-gray-500 mt-0.5 truncate" [title]="ev.detalle">{{ ev.detalle }}</p>
            </div>

            <div class="text-right shrink-0 hidden md:block">
              <div class="text-xs font-medium text-gray-700">{{ ev.usuario }}</div>
              <div class="text-[10px] text-gray-400">{{ ev.rol }}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] font-mono text-gray-400">{{ ev.timestamp.split(' ')[1] }}</div>
              <div class="text-[10px] text-gray-300">{{ ev.timestamp.split(' ')[0] }}</div>
            </div>
          </button>

          @if (expanded() === ev.id) {
            <div class="px-4 pb-4 pt-0 bg-gray-50/60 border-t border-gray-100">
              <div class="grid grid-cols-2 md:grid-cols-4 gap-6 mt-3 text-xs">
                <div>
                  <p class="text-gray-400 uppercase font-semibold text-[10px] mb-0.5">Evento ID</p>
                  <p class="font-mono text-gray-600">{{ ev.id }}</p>
                </div>
                <div>
                  <p class="text-gray-400 uppercase font-semibold text-[10px] mb-0.5">Trace ID</p>
                  <p class="font-mono text-gray-600 break-all">{{ ev.traceId }}</p>
                </div>
                <div>
                  <p class="text-gray-400 uppercase font-semibold text-[10px] mb-0.5">IP origen</p>
                  <p class="font-mono text-gray-600">{{ ev.ip }}</p>
                </div>
                <div>
                  <p class="text-gray-400 uppercase font-semibold text-[10px] mb-0.5">Timestamp</p>
                  <p class="font-mono text-gray-600">{{ ev.timestamp }}</p>
                </div>
                <div class="col-span-2 md:col-span-4">
                  <p class="text-gray-400 uppercase font-semibold text-[10px] mb-0.5">Detalle del evento</p>
                  <p class="text-gray-700">{{ ev.detalle }}</p>
                </div>
              </div>
              <div class="mt-3 flex items-center gap-2">
                <div class="flex items-center gap-1.5 text-[10px] text-gray-400 bg-white border border-gray-200 px-2 py-1 rounded">
                  Evento registrado automáticamente
                </div>
              </div>
            </div>
          }
        </div>
      </ng-template>

      <p class="text-xs text-gray-400 mt-3">Cada acción sobre una reserva queda registrada automáticamente con fecha, usuario y origen.</p>
    </div>
  `,
})
export class AuditPageComponent {
  private dataService = inject(DataService);

  readonly Search = Search;
  readonly Filter = Filter;
  readonly CheckCircle = CheckCircle;
  readonly Clock = Clock;
  readonly UserCheck = UserCheck;
  readonly Package = Package;
  readonly RotateCcw = RotateCcw;
  readonly XCircle = XCircle;
  readonly ChevronRight = ChevronRight;
  readonly Download = Download;

  data = this.dataService;
  private toast = inject(ToastService);

  private route = inject(ActivatedRoute);
  search = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  filterType = signal<EventType | 'ALL'>('ALL');
  expanded = signal<string | null>(null);
  openGroup = signal<string | null>(null);
  view = signal<'bookings' | 'events'>('bookings');
  exporting = signal(false);

  // ---------- Período ----------
  readonly presets: { id: Exclude<RangePreset, 'custom'> | 'all'; label: string }[] = [
    ...RANGE_PRESETS,
    { id: 'all', label: 'Todo' },
  ];
  preset = signal<RangePreset | 'all'>('7d');
  /** Fechas de los inputs; vacías = sin límite. */
  from = signal('');
  to = signal('');
  /** Período con el que se hizo la última consulta (lo que se ve y lo que se exporta). */
  private applied = signal({ from: '', to: '' });
  customOpen = signal(false);
  dateError = signal<string | null>(null);
  readonly todayISO = toIsoDate(new Date());
  readonly periodDetail = computed(() => {
    const { from, to } = this.applied();
    const preset = this.preset();
    if (from && to) return rangeDetail({ preset: preset === 'all' ? 'custom' : preset, from, to });
    if (from) return `Desde el ${formatDay(from)}`;
    if (to) return `Hasta el ${formatDay(to)}`;
    return 'Todo el historial';
  });

  constructor() {
    // Si llega con ?q=, se busca en todo el historial: la reserva puede ser antigua
    this.applyPreset(this.search() ? 'all' : '7d');
  }

  applyPreset(preset: Exclude<RangePreset, 'custom'> | 'all'): void {
    this.preset.set(preset);
    const range = preset === 'all' ? { from: '', to: '' } : presetRange(preset);
    this.from.set(range.from);
    this.to.set(range.to);
    this.customOpen.set(false);
    this.dateError.set(null);
    this.load();
  }

  /** Aplica las fechas del período personalizado (puede quedar abierto por un extremo). */
  applyFilters(): void {
    const from = this.from();
    const to = this.to();
    const error = from && to ? validateRange(from, to) : from || to ? null : 'Indica al menos una fecha.';
    this.dateError.set(error);
    if (error) return;
    this.preset.set('custom');
    this.load();
  }

  private load(): void {
    const from = this.from();
    const to = this.to();
    this.applied.set({ from, to });
    this.dataService.loadAuditEvents(from || to ? { from, to } : {});
  }

  onFromDate(value: string): void {
    this.from.set(value);
    this.dateError.set(null);
    if (value && this.to() && value > this.to()) {
      this.to.set(value);
    }
  }

  onToDate(value: string): void {
    this.to.set(value);
    this.dateError.set(null);
    if (value && this.from() && value < this.from()) {
      this.from.set(value);
    }
  }

  clearFilters(): void {
    this.search.set('');
    this.filterType.set('ALL');
    this.applyPreset('7d');
  }

  eventTypes: EventType[] = EVENT_TYPES;

  eventIcon = (t: EventType) => EVENT_CONFIG[t].icon;
  eventColor = (t: EventType) => EVENT_CONFIG[t].color;
  eventBg = (t: EventType) => EVENT_CONFIG[t].bg;
  eventText = (t: EventType) => EVENT_CONFIG[t].text;

  countByType(t: EventType): number {
    return this.dataService.auditEvents().filter((e) => e.tipo === t).length;
  }

  filtered = computed(() => {
    const term = this.search();
    const type = this.filterType();
    return this.dataService.auditEvents().filter((e) => {
      const matchSearch = matchesText(term, e.reservaId, e.usuario, e.lab, e.detalle);
      const matchType = type === 'ALL' || e.tipo === type;
      return matchSearch && matchType;
    });
  });

  // ---------- Agrupación y paginación ----------

  readonly flow = AUDIT_FLOW;
  readonly limit = AUDIT_LIMIT;
  readonly truncated = computed(() => this.dataService.auditEvents().length >= AUDIT_LIMIT);

  /** Reservas con al menos un evento que cumple los filtros, mostradas con todos sus eventos del período. */
  readonly groups = computed<AuditGroup[]>(() => {
    const matching = new Set(this.filtered().map((e) => e.reservaId));
    return groupByBooking(this.dataService.auditEvents()).filter((g) => matching.has(g.reservaId));
  });

  /** Lo que se exporta (todas las páginas): los eventos que corresponden a la vista actual, del más reciente al más antiguo. */
  readonly exportRows = computed<AuditEvent[]>(() =>
    this.view() === 'events'
      ? this.filtered()
      : this.groups().flatMap((g) => [...g.events].reverse())
  );

  pageSize = signal(10);
  /** Vuelve a la página 1 cuando cambian los filtros, la vista, el período o el tamaño de página. */
  private page = linkedSignal<unknown, number>({
    source: () => [this.view(), this.search(), this.filterType(), this.pageSize(), this.applied()],
    computation: () => 1,
  });
  readonly totalRows = computed(() => (this.view() === 'bookings' ? this.groups().length : this.filtered().length));
  readonly currentPage = computed(() =>
    Math.min(Math.max(1, this.page()), Math.max(1, Math.ceil(this.totalRows() / this.pageSize())))
  );
  private slice<T>(items: T[]): T[] {
    const start = (this.currentPage() - 1) * this.pageSize();
    return items.slice(start, start + this.pageSize());
  }
  readonly pagedGroups = computed(() => this.slice(this.groups()));
  readonly pagedEvents = computed(() => this.slice(this.filtered()));

  goToPage(p: number): void {
    this.page.set(p);
    this.expanded.set(null);
    this.openGroup.set(null);
  }

  toggleGroup(reservaId: string): void {
    this.openGroup.update((cur) => (cur === reservaId ? null : reservaId));
    this.expanded.set(null);
  }

  /** "2026-12-11 09:14:03" -> "11-12 09:14" */
  shortDate(timestamp: string): string {
    const [date, time = ''] = timestamp.split(' ');
    const [, month, day] = date.split('-');
    return `${day}-${month} ${time.slice(0, 5)}`;
  }

  stepsLabel(g: AuditGroup): string {
    return g.cancelada ? 'Reserva cancelada' : `Paso ${g.pasos} de ${AUDIT_FLOW.length}`;
  }

  chipClass(active: boolean): string {
    const base = 'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors';
    return active
      ? `${base} bg-[#5cb85c] border-[#5cb85c] text-white`
      : `${base} bg-white border-gray-200 text-gray-600 hover:bg-gray-50`;
  }

  tabClass(active: boolean): string {
    const base = 'px-3 py-1 rounded-md text-xs font-medium transition-colors';
    return active ? `${base} bg-[#5cb85c] text-white` : `${base} text-gray-600 hover:bg-gray-50`;
  }

  dateInputClass(): string {
    const base = 'border rounded-lg px-3 py-2 text-sm focus:outline-none text-gray-600';
    return this.dateError() ? `${base} border-red-400 bg-red-50` : `${base} border-gray-200 bg-white focus:border-[#5cb85c]`;
  }

  // ---------- Exportar ----------

  exportCsv(): void {
    const rows = this.exportRows();
    if (!rows.length) return;
    this.download(new Blob([buildAuditCsv(rows)], { type: 'text/csv;charset=utf-8' }), this.fileName('csv'));
    this.toast.success(`CSV generado con ${rows.length} eventos.`);
  }

  async exportPdf(): Promise<void> {
    const rows = this.exportRows();
    if (!rows.length || this.exporting()) return;
    this.exporting.set(true);
    try {
      const { jsPDF } = await import('jspdf');
      const filters = [
        this.filterType() === 'ALL' ? '' : `Evento: ${this.filterType()}`,
        this.search().trim() ? `Búsqueda: "${this.search().trim()}"` : '',
      ].filter(Boolean).join(' · ');
      const doc = buildAuditPdf(jsPDF, { events: rows, period: this.periodDetail(), filters, generatedAt: new Date() });
      this.download(doc.output('blob'), this.fileName('pdf'));
      this.toast.success(`PDF generado con ${rows.length} eventos.`);
    } catch (err) {
      console.error('Error al generar el PDF de auditoría:', err);
      this.toast.error('No se pudo generar el PDF.');
    } finally {
      this.exporting.set(false);
    }
  }

  private fileName(extension: string): string {
    const { from, to } = this.applied();
    const period = from || to ? `${from || 'inicio'}-a-${to || 'hoy'}` : 'todo';
    return `auditoria-campuslab-${period}.${extension}`;
  }

  /** Descarga el archivo (separado para poder simularlo en las pruebas). */
  download(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  toggleExpanded(id: string): void {
    this.expanded.update((cur) => (cur === id ? null : id));
  }

  toggleTypeFilter(t: EventType): void {
    this.filterType.update((cur) => (cur === t ? 'ALL' : t));
  }

  onTypeChange(value: string): void {
    if (value === 'ALL') {
      this.filterType.set('ALL');
    } else {
      this.filterType.set(value as EventType);
    }
  }
}

