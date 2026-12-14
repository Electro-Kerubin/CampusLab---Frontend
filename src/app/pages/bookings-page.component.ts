import { Component, DestroyRef, inject, signal, computed, linkedSignal, Output, EventEmitter, effect, input, untracked, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DataService } from '../services/data.service';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { resourceIcon } from '../shared/resource-icons';
import { QR_STATUSES } from '../shared/booking-qr';
import { QrModalComponent } from '../components/qr-modal.component';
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
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  X,
  LucideIconData,
  Hourglass,
  CircleCheck,
  PackageOpen,
  CirclePlay,
  Undo2,
  CircleX,
} from 'lucide-angular';
import { matchesText } from '../shared/text-search';

type SortKey = 'id' | 'resource' | 'student' | 'purpose' | 'start' | 'status';

/** Texto, ícono y color del toast que confirma cada cambio de estado ("La reserva #12 (...) fue aprobada."). */
const STATUS_TOAST: Record<BookingStatus, { text: string; icon: LucideIconData; iconColor: string; tone: 'success' | 'warning' }> = {
  SOLICITADA: { text: 'volvió a quedar solicitada', icon: Hourglass, iconColor: 'text-amber-500', tone: 'success' },
  APROBADA: { text: 'fue aprobada', icon: CircleCheck, iconColor: 'text-green-600', tone: 'success' },
  EN_PREPARACION: { text: 'pasó a preparación', icon: PackageOpen, iconColor: 'text-blue-500', tone: 'success' },
  EN_USO: { text: 'quedó en uso', icon: CirclePlay, iconColor: 'text-sky-500', tone: 'success' },
  DEVUELTA: { text: 'fue devuelta', icon: Undo2, iconColor: 'text-gray-500', tone: 'success' },
  CANCELADA: { text: 'fue cancelada', icon: CircleX, iconColor: 'text-red-500', tone: 'warning' },
};

const textCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/**
 * Compara dos reservas por una columna. Textos en orden alfabético español (sin distinguir tildes ni mayúsculas,
 * y "Lab 2" antes que "Lab 10"); el estado sigue el flujo (Solicitada → … → Devuelta → Cancelada), no el alfabeto.
 */
function compareBookings(a: Booking, b: Booking, key: SortKey): number {
  switch (key) {
    case 'id':
      return a.id - b.id;
    case 'resource':
      return textCollator.compare(a.resourceNombre || `Recurso #${a.resourceId}`, b.resourceNombre || `Recurso #${b.resourceId}`);
    case 'student':
      return textCollator.compare(a.studentName || a.studentEmail, b.studentName || b.studentEmail);
    case 'purpose':
      return textCollator.compare(a.purpose ?? '', b.purpose ?? '');
    case 'start':
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    case 'status':
      return ALL_STATUSES.indexOf(a.status) - ALL_STATUSES.indexOf(b.status);
  }
}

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

export interface ReservationPrefill {
  resourceId: number;
  date: string;
  start: string;
  end: string;
}

/** Lee ?new=1&resourceId=&date=&start= ; devuelve null si falta algo o no tiene el formato esperado. */
export function prefillFrom(params: { get(name: string): string | null }): ReservationPrefill | null {
  const resourceId = Number(params.get('resourceId'));
  const date = params.get('date') ?? '';
  const start = params.get('start') ?? '';
  if (!params.get('new') || !Number.isInteger(resourceId) || resourceId <= 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) return null;
  const hour = Number(start.slice(0, 2));
  const end = hour === 23 ? '23:59' : `${pad(hour + 1)}:${start.slice(3)}`;
  return { resourceId, date, start, end };
}

/** Columnas visibles según los cortes md (768) y lg (1024) de Tailwind, contando la del chevron. */
function visibleColumnCount(): number {
  return window.innerWidth >= 1024 ? 7 : window.innerWidth >= 768 ? 5 : 4;
}

@Component({
  selector: 'app-new-reservation-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="fixed inset-0 bg-black/40 z-50 flex items-start justify-center overflow-y-auto p-4">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg my-auto">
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
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div class="col-span-2 sm:col-span-1">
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
  readonly prefill = input<ReservationPrefill | null>(null);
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

    // Los datos del calendario se aplican una sola vez, cuando el recurso ya está cargado
    const applied = effect(() => {
      const p = this.prefill();
      if (!p) return;
      const resource = this.dataService.resources().find((r) => r.id === p.resourceId);
      if (!resource) return;
      untracked(() => {
        this.selectResource(resource);
        this.date = p.date;
        this.startHour = p.start;
        this.endHour = p.end;
      });
      applied.destroy();
    });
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
  imports: [CommonModule, FormsModule, LucideAngularModule, NewReservationModalComponent, QrModalComponent],
  template: `
    <div class="p-4 sm:p-8">
      @if (showModal()) {
        <app-new-reservation-modal [prefill]="prefill()" (close)="closeModal()" (saved)="onSaved($event)" />
      }

      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-xl font-bold text-gray-900">{{ canSeeAll() ? 'Gestión de Reservas' : 'Mis Reservas' }}</h1>
        </div>
        @if (canCreateBooking()) {
          <button
            (click)="openModal()"
            class="flex shrink-0 whitespace-nowrap items-center gap-2 bg-[#5cb85c] hover:bg-[#449d44] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors shadow-sm"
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

      @if (canSeeAll()) {
        <div class="inline-flex mb-4 rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Qué reservas mostrar">
          @for (option of scopes; track option.id) {
            <button
              type="button"
              (click)="scope.set(option.id)"
              [attr.aria-pressed]="scope() === option.id"
              class="px-4 py-1.5 rounded-md text-xs font-semibold transition-colors"
              [class]="scope() === option.id ? 'bg-[#1a1d2e] text-white' : 'text-gray-600 hover:text-gray-900'"
            >
              {{ option.label }}
            </button>
          }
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
          Todas ({{ scoped().length }})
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
          <!-- table-fixed: los anchos salen de <colgroup>, no del contenido; así ordenar o paginar no mueve las columnas -->
          <table class="w-full sm:min-w-[480px] table-fixed text-sm">
            <colgroup>
              @for (col of columns; track col.key) {
                <col [class]="col.colCls" [style.width]="col.width" />
              }
              <col class="max-sm:!w-8" style="width: 44px" />
            </colgroup>
            <thead>
              <tr class="bg-gray-50 border-b border-gray-200">
                @for (col of columns; track col.key) {
                  <th
                    class="text-left px-2 sm:px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider"
                    [class]="col.cls"
                    [attr.aria-sort]="sortKey() === col.key ? (sortDir() === 'asc' ? 'ascending' : 'descending') : 'none'"
                  >
                    <button
                      type="button"
                      (click)="toggleSort(col.key)"
                      [attr.data-sort]="col.key"
                      [title]="sortTitle(col.key, col.label)"
                      class="inline-flex max-w-full items-center gap-1 uppercase tracking-wider hover:text-gray-800 transition-colors"
                      [class.text-gray-900]="sortKey() === col.key"
                    >
                      <span class="truncate">{{ col.label }}</span>
                      <lucide-icon
                        [img]="sortKey() !== col.key ? ArrowUpDown : sortDir() === 'asc' ? ArrowUp : ArrowDown"
                        size="12"
                        [class]="sortKey() === col.key ? 'text-[#5cb85c]' : 'text-gray-300'"
                      />
                    </button>
                  </th>
                }
                <th class="px-1 sm:px-4 py-3"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              @for (b of paged(); track b.id) {
                <tr
                  (click)="toggleSelected(b)"
                  class="hover:bg-gray-50 cursor-pointer transition-colors"
                  [class.bg-blue-50]="selected()?.id === b.id"
                  [attr.aria-expanded]="selected()?.id === b.id"
                >
                  <!-- Cada texto se recorta con "…" (truncate) y el title muestra el texto completo al pasar el mouse -->
                  <td class="px-2 sm:px-4 py-3">
                    <span class="block truncate font-mono text-xs text-gray-500" [title]="'#' + b.id">#{{ b.id }}</span>
                  </td>
                  <td class="px-2 sm:px-4 py-3">
                    <span class="block truncate max-sm:whitespace-normal max-sm:line-clamp-2 font-medium text-gray-900" data-cell="resource" [title]="resourceName(b)">{{ resourceName(b) }}</span>
                    <!-- En celular la columna Fecha no cabe: la fecha va bajo el recurso -->
                    <span class="block lg:hidden text-[10px] text-gray-400 font-mono">{{ b.startTime | date: 'dd-MM HH:mm' }}</span>
                  </td>
                  <td class="px-4 py-3 hidden lg:table-cell">
                    <span class="block min-w-0" data-cell="student" [title]="b.studentName ? b.studentName + ' · ' + b.studentEmail : b.studentEmail">
                      @if (b.studentName) {
                        <span class="block truncate text-gray-900 text-xs font-medium">{{ b.studentName }}</span>
                        <span class="block truncate text-gray-400 text-[10px]">{{ b.studentEmail }}</span>
                      } @else {
                        <span class="block truncate text-gray-900 text-xs font-medium">{{ b.studentEmail }}</span>
                      }
                    </span>
                  </td>
                  <td class="px-4 py-3 hidden md:table-cell">
                    <span class="block truncate text-gray-600 text-xs" data-cell="purpose" [title]="b.purpose">{{ b.purpose }}</span>
                  </td>
                  <td class="px-4 py-3 hidden lg:table-cell">
                    <div class="truncate text-gray-900 text-xs">{{ b.startTime | date: 'dd-MM-yyyy' }}</div>
                    <div class="truncate text-gray-400 text-[10px] font-mono">{{ b.startTime | date: 'HH:mm' }}–{{ b.endTime | date: 'HH:mm' }}</div>
                  </td>
                  <td class="px-2 sm:px-4 py-3">
                    <span
                      class="inline-block max-w-full truncate max-sm:whitespace-normal max-sm:text-center align-middle px-2.5 py-1 rounded-full text-[10px] font-bold"
                      [class]="statusClass(b.status)"
                      [title]="statusLabel(b.status)"
                    >
                      {{ statusLabel(b.status) }}
                    </span>
                  </td>
                  <td class="px-1 sm:px-4 py-3">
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
                      <td [attr.colspan]="detailSpan()" class="p-0">
                        <div class="border-t border-gray-200 bg-blue-50/40 p-4 sm:p-5">
                          <div class="flex items-center justify-between mb-3">
                            <h4 class="font-semibold text-gray-800 text-sm">Reserva #{{ sel.id }} — Detalle</h4>
                            <button (click)="selected.set(null)" aria-label="Cerrar detalle" class="text-gray-400 hover:text-gray-600">
                              <lucide-icon [img]="X" size="14" />
                            </button>
                          </div>
                          <!-- En el detalle el texto se muestra completo (con salto de línea si es largo) -->
                          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 mb-4">
                            <div class="min-w-0"><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Recurso</p><p class="text-sm font-medium text-gray-800 break-words">{{ resourceName(sel) }}</p></div>
                            <div class="min-w-0"><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Solicitante</p>@if (sel.studentName) {<p class="text-sm font-medium text-gray-800 break-words">{{ sel.studentName }}</p>}<p class="text-xs text-gray-600 break-words">{{ sel.studentEmail }}</p></div>
                            <div class="min-w-0"><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Propósito</p><p class="text-sm font-medium text-gray-800 break-words">{{ sel.purpose }}</p></div>
                            <div><p class="text-[10px] text-gray-400 uppercase font-semibold mb-0.5">Horario</p><p class="text-sm font-medium text-gray-800">{{ sel.startTime | date: 'dd-MM-yyyy HH:mm' }} – {{ sel.endTime | date: 'HH:mm' }}</p></div>
                          </div>

                          @if (hasQr(sel.status)) {
                            <button type="button" (click)="qrBooking.set(sel)" data-show-qr class="mb-3 w-full sm:w-auto px-3 py-3 sm:py-1.5 rounded-lg text-sm sm:text-xs font-semibold border border-gray-300 bg-white text-gray-700 hover:bg-gray-50">
                              Ver QR
                            </button>
                          }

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

        @if (filtered().length > 0) {
          <nav
            aria-label="Paginación de reservas"
            class="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-xs text-gray-500"
          >
            <div class="flex items-center gap-2">
              <label for="bookings-page-size">Filas por página</label>
              <select
                id="bookings-page-size"
                [ngModel]="pageSize()"
                (ngModelChange)="pageSize.set(+$event)"
                class="border border-gray-200 rounded-md pl-2 pr-7 py-1 text-xs bg-white focus:outline-none focus:border-[#5cb85c]"
              >
                @for (n of pageSizes; track n) {
                  <option [ngValue]="n">{{ n }}</option>
                }
              </select>
              <span data-range>{{ rangeLabel() }}</span>
            </div>

            <div class="flex items-center gap-1">
              <button
                type="button"
                (click)="goToPage(currentPage() - 1)"
                [disabled]="currentPage() === 1"
                aria-label="Página anterior"
                class="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <lucide-icon [img]="ChevronLeft" size="14" />
              </button>
              @for (p of pageButtons(); track $index) {
                @if (p === null) {
                  <span class="px-1.5 text-gray-400" aria-hidden="true">…</span>
                } @else {
                  <button
                    type="button"
                    (click)="goToPage(p)"
                    [attr.aria-current]="p === currentPage() ? 'page' : null"
                    [attr.aria-label]="'Página ' + p"
                    class="min-w-[28px] h-7 px-2 rounded-md font-medium transition-colors"
                    [class]="p === currentPage() ? 'bg-[#5cb85c] text-white' : 'text-gray-600 hover:bg-gray-100'"
                  >
                    {{ p }}
                  </button>
                }
              }
              <button
                type="button"
                (click)="goToPage(currentPage() + 1)"
                [disabled]="currentPage() === totalPages()"
                aria-label="Página siguiente"
                class="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <lucide-icon [img]="ChevronRight" size="14" />
              </button>
            </div>
          </nav>
        }
      </div>

      @if (qrBooking(); as q) {
        <app-qr-modal [booking]="q" (dismissed)="qrBooking.set(null)" />
      }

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
  readonly ArrowUp = ArrowUp;
  readonly ArrowDown = ArrowDown;
  readonly ArrowUpDown = ArrowUpDown;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly X = X;

  data = this.dataService;

  canCreateBooking(): boolean {
    return this.auth.hasAnyRole('ESTUDIANTE', 'TECNICO', 'ADMIN');
  }

  canChangeStatus(): boolean {
    return this.auth.hasAnyRole('TECNICO', 'ADMIN');
  }

  /** Técnico y Admin ven las reservas de todos; al resto el backend solo le entrega las suyas. */
  canSeeAll(): boolean {
    return this.auth.hasAnyRole('TECNICO', 'ADMIN');
  }

  readonly scopes = [
    { id: 'all', label: 'Todas las reservas' },
    { id: 'mine', label: 'Mis reservas' },
  ] as const;
  scope = signal<'all' | 'mine'>('all');

  scoped = computed<Booking[]>(() => {
    const all = this.dataService.bookings();
    if (this.scope() === 'all') return all;
    const email = this.auth.currentUser()?.email?.toLowerCase();
    return all.filter((b) => !!email && b.studentEmail?.toLowerCase() === email);
  });

  private route = inject(ActivatedRoute);
  search = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  filterStatus = signal<BookingStatus | 'ALL'>('ALL');
  showModal = signal(false);
  /** Datos con los que llega "Nueva reserva" desde el calendario. */
  prefill = signal<ReservationPrefill | null>(prefillFrom(this.route.snapshot.queryParamMap));
  qrBooking = signal<Booking | null>(null);
  selected = signal<Booking | null>(null);
  /** La fila de detalle abarca solo las columnas visibles: con un colspan mayor, table-fixed aplasta las demás. */
  readonly detailSpan = signal(visibleColumnCount());

  @HostListener('window:resize')
  onResize(): void {
    this.detailSpan.set(visibleColumnCount());
  }
  changingStatus = signal(false);
  statusError = signal<string | null>(null);

  allStatuses: BookingStatus[] = ALL_STATUSES;

  constructor() {
    if (this.prefill() && this.canCreateBooking()) this.showModal.set(true);
  }

  openModal(): void {
    this.prefill.set(null);
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.prefill.set(null);
  }

  hasQr(s: BookingStatus): boolean {
    return QR_STATUSES.includes(s);
  }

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
      acc[s] = this.scoped().filter((b) => b.status === s).length;
    }
    return acc;
  });

  filtered = computed<Booking[]>(() => {
    const term = this.search().trim();
    // "1" o "#1" busca la reserva con ese ID exacto (antes "1" también traía la 10, la 21, el recurso 101, alumno1@…)
    const idMatch = /^#?(\d+)$/.exec(term);
    const id = idMatch ? Number(idMatch[1]) : null;
    const status = this.filterStatus();
    return this.scoped().filter((b) => {
      const matchSearch =
        id !== null
          ? b.id === id
          : matchesText(term, b.resourceNombre, b.studentName, b.studentEmail);
      const matchStatus = status === 'ALL' || b.status === status;
      return matchSearch && matchStatus;
    });
  });

  // --- Orden por columnas ---
  /**
   * Columnas con ancho fijo (width null = se reparte el espacio que sobra). cls oculta la celda en pantallas angostas
   * y colCls oculta su <col>, para que una columna oculta no deje un hueco: en móvil quedan ID, Recurso y Estado.
   */
  readonly columns: { key: SortKey; label: string; cls: string; colCls: string; width: string | null }[] = [
    { key: 'id', label: 'ID', cls: '', colCls: 'max-sm:!w-14', width: '84px' },
    { key: 'resource', label: 'Recurso', cls: '', colCls: '', width: null },
    { key: 'student', label: 'Solicitante', cls: 'hidden lg:table-cell', colCls: 'hidden lg:table-column', width: '22%' },
    { key: 'purpose', label: 'Propósito', cls: 'hidden md:table-cell', colCls: 'hidden md:table-column', width: '22%' },
    { key: 'start', label: 'Fecha / Hora', cls: 'hidden lg:table-cell', colCls: 'hidden lg:table-column', width: '140px' },
    { key: 'status', label: 'Estado', cls: '', colCls: 'max-sm:!w-[104px]', width: '140px' },
  ];

  resourceName(b: Booking): string {
    return b.resourceNombre || `Recurso #${b.resourceId}`;
  }
  sortKey = signal<SortKey | null>(null);
  sortDir = signal<'asc' | 'desc'>('asc');

  /** Clic en un encabezado: ascendente → descendente → sin orden (el original). Otra columna parte en ascendente. */
  toggleSort(key: SortKey): void {
    if (this.sortKey() !== key) {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    } else if (this.sortDir() === 'asc') {
      this.sortDir.set('desc');
    } else {
      this.sortKey.set(null);
      this.sortDir.set('asc');
    }
  }

  sortTitle(key: SortKey, label: string): string {
    if (this.sortKey() !== key) return `Ordenar por ${label.toLowerCase()} (ascendente)`;
    return this.sortDir() === 'asc' ? `Ordenar por ${label.toLowerCase()} (descendente)` : 'Quitar orden';
  }

  /** Lista filtrada y ordenada. Ante empate, por ID, así el orden es estable entre recargas. */
  sorted = computed<Booking[]>(() => {
    const key = this.sortKey();
    const list = this.filtered();
    if (!key) return list;
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => (compareBookings(a, b, key) || a.id - b.id) * dir);
  });

  // --- Paginación ---
  readonly pageSizes = [5, 10, 25] as const;
  pageSize = signal<number>(10);
  /** Vuelve a la página 1 cada vez que cambian la búsqueda, el filtro, el orden o el tamaño de página. */
  page = linkedSignal<unknown, number>({
    source: () => [this.search(), this.filterStatus(), this.scope(), this.pageSize(), this.sortKey(), this.sortDir()],
    computation: () => 1,
  });

  totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  /** La página pedida, acotada: si la lista se achica (p. ej. al recargar) no queda en una página vacía. */
  currentPage = computed(() => Math.min(Math.max(1, this.page()), this.totalPages()));

  paged = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.sorted().slice(start, start + this.pageSize());
  });

  rangeLabel = computed(() => {
    const total = this.filtered().length;
    const start = (this.currentPage() - 1) * this.pageSize() + 1;
    const end = Math.min(start + this.pageSize() - 1, total);
    return `${start}–${end} de ${total}`;
  });

  /** Botones de página: primera, última y las vecinas de la actual; null = "…". Ej.: 1 … 4 5 6 … 29 */
  pageButtons = computed<(number | null)[]>(() => {
    const total = this.totalPages();
    const cur = this.currentPage();
    const wanted = new Set([1, total, cur - 1, cur, cur + 1].filter((p) => p >= 1 && p <= total));
    const sorted = [...wanted].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    sorted.forEach((p, i) => {
      if (i > 0 && p - sorted[i - 1] === 2) out.push(p - 1); // un solo número escondido: se muestra en vez de "…"
      else if (i > 0 && p - sorted[i - 1] > 2) out.push(null);
      out.push(p);
    });
    return out;
  });

  goToPage(p: number): void {
    this.page.set(Math.min(Math.max(1, p), this.totalPages()));
    this.selected.set(null);
  }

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
        this.closeModal();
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
        const t = STATUS_TOAST[updated?.status ?? status];
        const name = updated ? ` (${this.resourceName(updated)})` : '';
        const message = `La reserva #${id}${name} ${t.text}.`;
        // Cancelar no es un error, pero tampoco una buena noticia: se avisa en ámbar, no en verde
        if (t.tone === 'warning') {
          this.toast.warning(message, { icon: t.icon, iconColor: t.iconColor });
        } else {
          this.toast.success(message, { icon: t.icon, iconColor: t.iconColor });
        }
      },
      error: (err) => {
        this.changingStatus.set(false);
        console.error('Error al actualizar estado:', err);
        const msg = err?.error?.message || 'No se pudo cambiar el estado de la reserva.';
        this.statusError.set(msg);
        this.toast.error(`Reserva #${id}: ${msg}`);
      },
    });
  }
}

