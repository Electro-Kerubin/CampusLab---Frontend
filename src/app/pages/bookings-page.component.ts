import { Component, DestroyRef, inject, signal, computed, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DataService } from '../services/data.service';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { resourceIcon } from '../shared/resource-icons';
import {
  Booking,
  BookingStatus,
  CatalogResource,
  CreateBookingRequest,
  STATUS_LABELS,
  STATUS_CLASSES,
  ALL_STATUSES,
  VALID_TRANSITIONS,
} from '../models';
import {
  LucideAngularModule,
  Plus,
  Search,
  Filter,
  ChevronRight,
  X,
} from 'lucide-angular';
import { matchesText } from '../shared/text-search';

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD en hora local (toISOString usaría UTC: en Chile, de noche, daría el día siguiente). */
export function toLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** HH:mm en hora local. */
export function toLocalTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Fecha y hora de los inputs como instante local. */
function parseLocal(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/** Próxima hora en punto, por una hora. Si eso ya no cae hoy, mañana de 09:00 a 10:00. */
export function defaultSlot(now: Date): { date: string; start: string; end: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  if (toLocalDate(start) !== toLocalDate(now) || toLocalDate(end) !== toLocalDate(now)) {
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return { date: toLocalDate(tomorrow), start: '09:00', end: '10:00' };
  }
  return { date: toLocalDate(start), start: toLocalTime(start), end: toLocalTime(end) };
}

@Component({
  selector: 'app-new-reservation-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
        <div class="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 class="font-bold text-gray-900">Nueva Reserva</h2>
          <button (click)="close.emit()" class="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-lg">
            <lucide-icon [img]="X" size="18" />
          </button>
        </div>
        <div class="p-4 sm:p-8 space-y-6">
          @if (error()) {
            <div class="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {{ error() }}
            </div>
          }
          <div class="relative">
            <label class="block text-xs font-semibold text-gray-600 mb-1.5">Recurso (laboratorio, equipo o insumo)</label>
            <input
              type="text"
              [(ngModel)]="resourceSearch"
              (ngModelChange)="onResourceSearchChange()"
              (focus)="showResourceList.set(true)"
              (blur)="onResourceBlur()"
              placeholder="Buscar por nombre o laboratorio..."
              autocomplete="off"
              class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#5cb85c] bg-gray-50"
            />
            @if (showResourceList() && filteredResources().length > 0) {
              <div class="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                @for (r of filteredResources(); track r.id) {
                  <button
                    type="button"
                    (mousedown)="selectResource(r)"
                    class="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center justify-between transition-colors"
                  >
                    <span class="flex items-center gap-2.5">
                      <lucide-icon [img]="resourceIcon(r)" size="16" class="text-[#449d44] shrink-0" aria-hidden="true" />
                      <span>
                      <span class="font-medium text-gray-900">{{ r.name }}</span>
                      <span class="text-[11px] text-gray-400 block">{{ r.labName || ('Lab #' + r.labId) }} · {{ resourceTypeLabel(r.resourceType) }}</span>
                      </span>
                    </span>
                    <span class="text-[10px] text-gray-400 font-mono">#{{ r.id }}</span>
                  </button>
                }
              </div>
            }
            @if (showResourceList() && resourceSearch.trim() && filteredResources().length === 0) {
              <div class="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg px-3 py-2 text-xs text-gray-400">
                No se encontraron recursos que coincidan.
              </div>
            }
            @if (selectedResource(); as sel) {
              <p class="text-[11px] text-[#5cb85c] mt-1 font-medium">✓ {{ sel.name }} — {{ sel.labName || ('Lab #' + sel.labId) }}</p>
            } @else {
              <p class="text-[11px] text-gray-400 mt-1">Busca y selecciona un recurso del catálogo.</p>
            }
          </div>
          @let errs = fieldErrors();
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label for="booking-date" class="block text-xs font-semibold text-gray-600 mb-1.5">Fecha</label>
              <input
                id="booking-date"
                type="date"
                [(ngModel)]="date"
                [attr.min]="minDate()"
                [attr.aria-invalid]="!!errs.date"
                class="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none"
                [class]="inputClass(errs.date)"
              />
              @if (errs.date) {
                <p class="text-[11px] text-red-600 mt-1" data-error="date">{{ errs.date }}</p>
              }
            </div>
            <div>
              <label for="booking-start" class="block text-xs font-semibold text-gray-600 mb-1.5">Desde</label>
              <input
                id="booking-start"
                type="time"
                [(ngModel)]="startHour"
                [attr.min]="minStart()"
                [attr.aria-invalid]="!!errs.start"
                class="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none"
                [class]="inputClass(errs.start)"
              />
              @if (errs.start) {
                <p class="text-[11px] text-red-600 mt-1" data-error="start">{{ errs.start }}</p>
              }
            </div>
            <div>
              <label for="booking-end" class="block text-xs font-semibold text-gray-600 mb-1.5">Hasta</label>
              <input
                id="booking-end"
                type="time"
                [(ngModel)]="endHour"
                [attr.min]="minEnd()"
                [attr.aria-invalid]="!!errs.end"
                class="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none"
                [class]="inputClass(errs.end)"
              />
              @if (errs.end) {
                <p class="text-[11px] text-red-600 mt-1" data-error="end">{{ errs.end }}</p>
              }
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-600 mb-1.5">Propósito / Descripción</label>
            <textarea rows="3" [(ngModel)]="purpose" placeholder="Describe brevemente el uso requerido..." class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#5cb85c] bg-gray-50 resize-none"></textarea>
          </div>
        </div>
        <div class="flex gap-3 p-6 border-t border-gray-100 pt-4">
          <button (click)="close.emit()" class="flex-1 border border-gray-200 text-gray-600 rounded-lg px-4 py-2 text-sm font-medium hover:bg-gray-50 transition-colors">
            Cancelar
          </button>
          <button
            (click)="submit()"
            [disabled]="!canSubmit() || submitting()"
            class="flex-1 bg-[#5cb85c] hover:bg-[#449d44] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
          >
            {{ submitting() ? 'Enviando…' : 'Enviar Solicitud' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class NewReservationModalComponent {
  private dataService = inject(DataService);
  private toast = inject(ToastService);

  readonly X = X;
  readonly resourceIcon = resourceIcon;
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<CreateBookingRequest>();

  resourceSearch = '';
  selectedResource = signal<CatalogResource | null>(null);
  showResourceList = signal(false);

  /**
   * Hora actual que usa la validación. Se refresca cada 30 s: si el usuario deja el formulario abierto y la hora
   * elegida queda en el pasado, los campos se marcan en rojo sin tener que tocarlos. Al enviar se vuelve a leer.
   */
  now = signal(new Date());

  // Por defecto: la próxima hora en punto, por una hora (fechas en hora LOCAL, no en UTC)
  date = '';
  startHour = '';
  endHour = '';
  purpose = '';

  submitting = signal(false);
  error = signal<string | null>(null);

  constructor() {
    this.dataService.loadResources();
    const slot = defaultSlot(this.now());
    this.date = slot.date;
    this.startHour = slot.start;
    this.endHour = slot.end;

    const timer = setInterval(() => this.now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Hoy (hora local): no se puede elegir un día anterior. */
  minDate(): string {
    return toLocalDate(this.now());
  }

  /** Si la reserva es hoy, la hora de inicio no puede ser anterior a la actual. */
  minStart(): string | null {
    return this.date === this.minDate() ? toLocalTime(this.now()) : null;
  }

  /** El término debe ser posterior al inicio (y, si es hoy, a la hora actual). */
  minEnd(): string | null {
    const candidates = [this.startHour, this.minStart()].filter((v): v is string => !!v);
    return candidates.length ? candidates.sort().at(-1)! : null;
  }

  /** Errores por campo. Se recalculan con la hora actual, por eso reaccionan al paso del tiempo. */
  fieldErrors(): { date: string | null; start: string | null; end: string | null } {
    const errors = { date: null as string | null, start: null as string | null, end: null as string | null };
    const now = this.now();
    if (this.date && this.date < toLocalDate(now)) {
      errors.date = 'La fecha no puede ser anterior a hoy.';
      return errors;
    }
    const start = this.date && this.startHour ? parseLocal(this.date, this.startHour) : null;
    const end = this.date && this.endHour ? parseLocal(this.date, this.endHour) : null;
    if (start && start < now) {
      errors.start = 'La hora de inicio no puede ser inferior a la hora actual.';
    }
    if (start && end && end <= start) {
      errors.end = 'La hora de término debe ser posterior a la hora de inicio.';
    } else if (end && end < now) {
      errors.end = 'La hora de término no puede ser inferior a la hora actual.';
    }
    return errors;
  }

  inputClass(error: string | null): string {
    return error
      ? 'border-red-500 bg-red-50 text-red-700 focus:border-red-500'
      : 'border-gray-200 bg-gray-50 focus:border-[#5cb85c]';
  }

  filteredResources(): CatalogResource[] {
    const list = this.dataService.resources();
    const matches = list.filter((r) => matchesText(this.resourceSearch, r.name, r.labName));
    return matches.slice(0, 20);
  }

  resourceTypeLabel(type: CatalogResource['resourceType']): string {
    return { SALA: 'Sala', EQUIPO: 'Equipo', INSUMO: 'Insumo' }[type];
  }

  selectResource(r: CatalogResource): void {
    this.selectedResource.set(r);
    this.resourceSearch = r.name;
    this.showResourceList.set(false);
  }

  onResourceSearchChange(): void {
    const sel = this.selectedResource();
    if (sel && this.resourceSearch !== sel.name) {
      this.selectedResource.set(null);
    }
    this.showResourceList.set(true);
  }

  onResourceBlur(): void {
    setTimeout(() => this.showResourceList.set(false), 150);
  }

  canSubmit(): boolean {
    return !!this.selectedResource() && !!this.date && !!this.startHour && !!this.endHour && !!this.purpose.trim();
  }

  submit(): void {
    this.error.set(null);
    // Caso borde: el formulario pudo quedar abierto un rato. Se valida con la hora de ESTE momento.
    this.now.set(new Date());

    const errs = this.fieldErrors();
    const first = errs.date ?? errs.start ?? errs.end;
    if (first) {
      this.error.set(first);
      const inPast = !!errs.date || errs.start?.includes('hora actual') || errs.end?.includes('hora actual');
      this.toast.error(inPast ? 'La fecha y hora no pueden ser inferiores a la hora actual.' : first);
      return;
    }

    this.saved.emit({
      resourceId: this.selectedResource()!.id,
      purpose: this.purpose.trim(),
      startTime: `${this.date}T${this.startHour}:00`,
      endTime: `${this.date}T${this.endHour}:00`,
    });
  }
}

@Component({
  selector: 'app-bookings-page',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, NewReservationModalComponent],
  template: `
    <div class="p-4 sm:p-8">
      @if (showModal()) {
        <app-new-reservation-modal (close)="showModal.set(false)" (saved)="onSaved($event)" />
      }

      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Gestión de Reservas</h1>
        </div>
        @if (canCreateBooking()) {
          <button
            (click)="showModal.set(true)"
            class="flex items-center gap-2 bg-[#5cb85c] hover:bg-[#449d44] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors shadow-sm"
          >
            <lucide-icon [img]="Plus" size="16" /> Nueva Reserva
          </button>
        }
      </div>

      @if (!canCreateBooking()) {
        <div class="mb-4 text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
          👁️ Tu rol ({{ auth.currentUser()?.role }}) tiene acceso de solo lectura a las reservas.
        </div>
      }

      <div class="flex flex-wrap gap-2 mb-4">
        <button
          (click)="filterStatus.set('ALL')"
          class="px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
          [class]="filterStatus() === 'ALL'
            ? 'bg-[#1a1d2e] text-white border-[#1a1d2e]'
            : 'text-gray-600 border-gray-200 hover:border-gray-400'"
        >
          Todas ({{ data.bookings().length }})
        </button>
        @for (s of allStatuses; track s) {
          <button
            (click)="toggleStatusFilter(s)"
            class="px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
            [class]="filterStatus() === s ? statusClass(s) : 'text-gray-500 border-gray-200 hover:border-gray-300'"
          >
            {{ statusLabel(s) }} ({{ counts()[s] ?? 0 }})
          </button>
        }
      </div>

      <div class="flex gap-3 mb-4">
        <div class="relative flex-1 max-w-sm">
          <lucide-icon [img]="Search" size="14" class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            placeholder="Buscar por ID, recurso, solicitante..."
            class="w-full border border-gray-200 rounded-lg pl-11 pr-3 py-2 text-sm focus:outline-none focus:border-[#5cb85c] bg-white"
          />
        </div>
        <button (click)="data.refreshBookings()" class="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 hover:border-gray-400 transition-colors bg-white">
          <lucide-icon [img]="Filter" size="14" /> Refrescar
        </button>
      </div>

      <div class="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 border-b border-gray-200">
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Recurso</th>
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden lg:table-cell">Solicitante</th>
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden md:table-cell">Propósito</th>
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider hidden lg:table-cell">Fecha / Hora</th>
                <th class="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado</th>
                <th class="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              @for (b of filtered(); track b.id) {
                <tr
                  (click)="toggleSelected(b)"
                  class="hover:bg-gray-50 cursor-pointer transition-colors"
                  [class.bg-blue-50]="selected()?.id === b.id"
                  [attr.aria-expanded]="selected()?.id === b.id"
                >
                  <td class="px-4 py-3">
                    <span class="font-mono text-xs text-gray-500">#{{ b.id }}</span>
                  </td>
                  <td class="px-4 py-3">
                    <span class="font-medium text-gray-900">{{ b.resourceNombre || ('Recurso #' + b.resourceId) }}</span>
                  </td>
                  <td class="px-4 py-3 hidden lg:table-cell">
                    <div class="text-gray-900 text-xs font-medium">{{ b.studentEmail }}</div>
                  </td>
                  <td class="px-4 py-3 hidden md:table-cell text-gray-600 text-xs">{{ b.purpose }}</td>
                  <td class="px-4 py-3 hidden lg:table-cell">
                    <div class="text-gray-900 text-xs">{{ b.startTime | date: 'dd-MM-yyyy' }}</div>
                    <div class="text-gray-400 text-[10px] font-mono">{{ b.startTime | date: 'HH:mm' }}–{{ b.endTime | date: 'HH:mm' }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <span class="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold" [class]="statusClass(b.status)">
                      {{ statusLabel(b.status) }}
                    </span>
                  </td>
                  <td class="px-4 py-3">
                    <lucide-icon
                      [img]="ChevronRight"
                      size="14"
                      class="text-gray-300 inline-block transition-transform"
                      [class.rotate-90]="selected()?.id === b.id"
                    />
                  </td>
                </tr>

                @if (selected(); as sel) {
                  @if (sel.id === b.id) {
                    <tr class="detail-row">
                      <td colspan="7" class="p-0">
                        <div class="border-t border-gray-200 bg-blue-50/40 p-5">
                          <div class="flex items-center justify-between mb-3">
                            <h4 class="font-semibold text-gray-800 text-sm">Reserva #{{ sel.id }} — Detalle</h4>
                            <button (click)="selected.set(null)" aria-label="Cerrar detalle" class="text-gray-400 hover:text-gray-600">
                              <lucide-icon [img]="X" size="14" />
                            </button>
                          </div>
                          <div class="grid grid-cols-2 md:grid-cols-4 gap-6 mb-4">
                            <div><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Recurso</p><p class="text-sm font-medium text-gray-800">{{ sel.resourceNombre || ('Recurso #' + sel.resourceId) }}</p></div>
                            <div><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Solicitante</p><p class="text-sm font-medium text-gray-800">{{ sel.studentEmail }}</p></div>
                            <div><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Propósito</p><p class="text-sm font-medium text-gray-800">{{ sel.purpose }}</p></div>
                            <div><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Horario</p><p class="text-sm font-medium text-gray-800">{{ sel.startTime | date: 'dd-MM-yyyy HH:mm' }} – {{ sel.endTime | date: 'HH:mm' }}</p></div>
                          </div>

                          @if (statusError(); as err) {
                            <div class="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-3">{{ err }}</div>
                          }

                          @if (canChangeStatus()) {
                            <div class="flex gap-2 flex-wrap">
                              @for (s of transitionsFor(sel.status); track s) {
                                <button
                                  (click)="changeStatus(sel.id, s)"
                                  [disabled]="changingStatus()"
                                  class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:opacity-80 disabled:opacity-50"
                                  [class]="statusClass(s)"
                                >
                                  → {{ statusLabel(s) }}
                                </button>
                              }
                              @if (transitionsFor(sel.status).length === 0) {
                                <p class="text-xs text-gray-400">{{ statusLabel(sel.status) }} es un estado final: no admite más transiciones.</p>
                              }
                            </div>
                          } @else {
                            <p class="text-xs text-gray-400">Solo TECNICO o ADMIN pueden cambiar el estado de una reserva.</p>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                }
              }
            </tbody>
          </table>
          @if (filtered().length === 0) {
            <div class="py-12 text-center text-gray-400 text-sm">No hay reservas que coincidan con los filtros</div>
          }
        </div>
      </div>

      <p class="text-xs text-gray-400 mt-3">Cada reserva sigue su flujo: Solicitada → Aprobada → En preparación → En uso → Devuelta, o se cancela cuando corresponde.</p>
    </div>
  `,
})
export class BookingsPageComponent {
  private dataService = inject(DataService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  readonly Plus = Plus;
  readonly Search = Search;
  readonly Filter = Filter;
  readonly ChevronRight = ChevronRight;
  readonly X = X;

  data = this.dataService;

  canCreateBooking(): boolean {
    return this.auth.hasAnyRole('ESTUDIANTE', 'TECNICO', 'ADMIN');
  }

  canChangeStatus(): boolean {
    return this.auth.hasAnyRole('TECNICO', 'ADMIN');
  }

  private route = inject(ActivatedRoute);
  search = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  filterStatus = signal<BookingStatus | 'ALL'>('ALL');
  showModal = signal(false);
  selected = signal<Booking | null>(null);
  changingStatus = signal(false);
  statusError = signal<string | null>(null);

  allStatuses: BookingStatus[] = ALL_STATUSES;

  statusLabel(s: BookingStatus): string {
    return STATUS_LABELS[s];
  }
  statusClass(s: BookingStatus): string {
    return STATUS_CLASSES[s];
  }
  transitionsFor(s: BookingStatus): BookingStatus[] {
    return VALID_TRANSITIONS[s];
  }

  counts = computed<Record<string, number>>(() => {
    const acc: Record<string, number> = {};
    for (const s of ALL_STATUSES) {
      acc[s] = this.dataService.bookings().filter((b) => b.status === s).length;
    }
    return acc;
  });

  filtered = computed<Booking[]>(() => {
    const term = this.search().trim();
    // "1" o "#1" busca la reserva con ese ID exacto (antes "1" también traía la 10, la 21, el recurso 101, alumno1@…)
    const idMatch = /^#?(\d+)$/.exec(term);
    const id = idMatch ? Number(idMatch[1]) : null;
    const status = this.filterStatus();
    return this.dataService.bookings().filter((b) => {
      const matchSearch =
        id !== null
          ? b.id === id
          : matchesText(term, b.resourceNombre, b.studentEmail);
      const matchStatus = status === 'ALL' || b.status === status;
      return matchSearch && matchStatus;
    });
  });

  toggleStatusFilter(s: BookingStatus): void {
    this.filterStatus.update((cur) => (cur === s ? 'ALL' : s));
  }

  toggleSelected(b: Booking): void {
    this.statusError.set(null);
    this.selected.update((cur) => (cur?.id === b.id ? null : b));
  }

  onSaved(payload: CreateBookingRequest): void {
    this.dataService.createBooking(payload).subscribe({
      next: () => {
        this.showModal.set(false);
        this.dataService.refreshBookings();
        this.toast.success('Reserva solicitada.');
      },
      error: (err) => {
        // El modal queda abierto para corregir; antes el error solo llegaba a la consola
        console.error('Error al crear reserva:', err);
        this.toast.error(`No se pudo crear la reserva: ${err?.error?.message || 'intenta de nuevo.'}`);
      },
    });
  }

  changeStatus(id: number, status: BookingStatus): void {
    this.statusError.set(null);
    this.changingStatus.set(true);
    this.dataService.updateBookingStatus(id, status).subscribe({
      next: (updated) => {
        this.changingStatus.set(false);
        this.selected.set(updated);
      },
      error: (err) => {
        this.changingStatus.set(false);
        console.error('Error al actualizar estado:', err);
        this.statusError.set(
          err?.error?.message || 'No se pudo cambiar el estado de la reserva.'
        );
      },
    });
  }
}

