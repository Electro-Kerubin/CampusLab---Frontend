import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-angular';
import { AuthService } from '../services/auth.service';
import { DataService } from '../services/data.service';
import { SCREEN_ROLES } from '../services/permissions';
import { Slot, buildWeek, weekStart } from '../shared/availability';
import { formatDay, parseIsoDate } from '../shared/report-range';
import { WeekPickerComponent } from '../components/week-picker.component';
import { matchesText, resourceLabel } from '../shared/text-search';
import { Booking, BookingStatus, CatalogResource, STATUS_LABELS } from '../models';

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const SLOT_CLASSES: Partial<Record<BookingStatus, string>> = {
  SOLICITADA: 'bg-yellow-100 text-yellow-800',
  APROBADA: 'bg-green-100 text-green-800',
  EN_PREPARACION: 'bg-blue-100 text-blue-800',
  EN_USO: 'bg-cyan-100 text-cyan-800',
};

const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

@Component({
  selector: 'app-calendar-page',
  standalone: true,
  imports: [FormsModule, LucideAngularModule, WeekPickerComponent],
  template: `
    <div class="p-4 sm:p-8 space-y-4">
      <h1 class="text-xl font-bold text-gray-900">Calendario de disponibilidad</h1>

      <div class="flex flex-wrap items-end gap-3">
        <label class="flex flex-col gap-1 text-[11px] font-semibold text-gray-500">
          Laboratorio
          <select [ngModel]="labId()" (ngModelChange)="onLab($event)" data-filter="lab" class="border border-gray-200 rounded-lg pl-3 pr-10 py-2 text-sm bg-white text-gray-600">
            <option [ngValue]="0">Todos</option>
            @for (l of data.labs(); track l.id) {
              <option [ngValue]="l.id">{{ l.name }}</option>
            }
          </select>
        </label>
        <div class="flex flex-col gap-1 text-[11px] font-semibold text-gray-500 w-96 max-w-full">
          Recurso
          <div class="relative font-normal" (focusout)="onFocusOut($event)">
            <button #trigger type="button" (click)="toggleList()" (keydown.escape)="closeList()" data-filter="resource" aria-haspopup="listbox" [attr.aria-expanded]="open()" class="w-full flex items-center justify-between gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white text-gray-600 text-left focus:outline-none focus:border-[#5cb85c]">
              <span class="truncate">{{ selected() ? label(selected()!) : 'Sin recursos' }}</span>
              <lucide-icon [img]="ChevronDown" size="14" class="shrink-0 text-gray-400" />
            </button>
            @if (open()) {
              <div class="absolute left-0 right-0 z-20 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg">
                <div class="p-2 border-b border-gray-100">
                  <input #box type="search" [ngModel]="term()" (ngModelChange)="onTerm($event)" (keydown)="onKey($event)" data-filter="name" placeholder="Buscar por nombre..." aria-label="Buscar recurso por nombre" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-700 focus:outline-none focus:border-[#5cb85c]" />
                </div>
                <ul role="listbox" aria-label="Recursos" class="max-h-64 overflow-y-auto py-1" (mousedown)="$event.preventDefault()">
                  @for (r of matches(); track r.id; let i = $index) {
                    <li>
                      <button type="button" role="option" tabindex="-1" (click)="pick(r.id)" [attr.aria-selected]="r.id === resourceId()" class="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100" [class.bg-gray-100]="i === active()" [class.font-semibold]="r.id === resourceId()">
                        {{ label(r) }}
                      </button>
                    </li>
                  } @empty {
                    <li class="px-3 py-2 text-sm text-gray-400">{{ term().trim() ? 'Ningún recurso coincide con "' + term().trim() + '".' : 'No hay recursos.' }}</li>
                  }
                </ul>
              </div>
            }
          </div>
        </div>
        <div class="flex items-center gap-1 ml-auto">
          <button type="button" (click)="moveWeek(-1)" aria-label="Semana anterior" class="p-2 border border-gray-200 bg-white rounded-lg hover:bg-gray-50">
            <lucide-icon [img]="ChevronLeft" size="14" />
          </button>
          <app-week-picker [monday]="monday()" (picked)="goToWeek($event)" />
          <button type="button" (click)="moveWeek(1)" aria-label="Semana siguiente" class="p-2 border border-gray-200 bg-white rounded-lg hover:bg-gray-50">
            <lucide-icon [img]="ChevronRight" size="14" />
          </button>
        </div>
      </div>

      <p class="text-xs text-gray-500">
        Semana del <strong data-week>{{ weekLabel() }}</strong>.
        @if (canBook) { Haz clic en un horario libre para reservarlo. }
      </p>

      @if (selected(); as r) {
        @if (r.status === 'MANTENIMIENTO' || r.status === 'BAJA') {
          <div class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800" role="status">
            Este recurso está {{ r.status === 'BAJA' ? 'dado de baja' : 'en mantenimiento' }}.
          </div>
        }
        <div class="bg-white border border-gray-200 rounded-xl shadow-sm overflow-x-auto">
          <table class="w-full min-w-[640px] table-fixed border-collapse text-xs">
            <thead>
              <tr class="border-b border-gray-200 bg-gray-50">
                <th class="sticky left-0 z-[1] bg-gray-50 w-14 py-2"><span class="sr-only">Hora</span></th>
                @for (d of week(); track d.date; let i = $index) {
                  <th class="py-2 font-semibold" [class]="d.isToday ? 'text-[#449d44]' : 'text-gray-500'">
                    {{ dayNames[i] }} {{ d.date.slice(8) }}-{{ d.date.slice(5, 7) }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (hour of hours(); track hour; let h = $index) {
                <tr class="border-b border-gray-100">
                  <th class="sticky left-0 z-[1] bg-white py-1 text-[10px] font-mono font-normal text-gray-400">{{ hourLabel(hour) }}</th>
                  @for (d of week(); track d.date) {
                    @let slot = d.slots[h];
                    <td class="p-0.5 border-l border-gray-100">
                      @if (slot.booking; as b) {
                        @if (canSeeOwner(b.studentEmail)) {
                          <button type="button" (click)="detail.set(b)" class="w-full h-7 rounded px-1 flex items-center truncate text-left hover:brightness-95" [class]="slotClass(b.status)" [title]="slotTitle(slot)" data-slot="busy">
                            <span class="truncate">{{ slotText(slot) }}</span>
                          </button>
                        } @else {
                          <div class="h-7 rounded px-1 flex items-center truncate" [class]="slotClass(b.status)" [title]="slotTitle(slot)" data-slot="busy">
                            <span class="truncate">{{ slotText(slot) }}</span>
                          </div>
                        }
                      } @else if (slot.past || !canBook) {
                        <div class="h-7 rounded" [class]="slot.past ? 'bg-gray-50' : ''" data-slot="closed"></div>
                      } @else {
                        <button
                          type="button"
                          (click)="book(slot)"
                          class="block w-full h-7 rounded text-transparent hover:bg-[#5cb85c]/15 hover:text-[#449d44] focus:bg-[#5cb85c]/15 focus:text-[#449d44]"
                          [attr.aria-label]="'Reservar ' + d.date + ' ' + hourLabel(hour)"
                          data-slot="free"
                        >
                          Reservar
                        </button>
                      }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="py-12 text-center text-sm text-gray-400">No hay recursos para mostrar.</div>
      }

      @if (detail(); as b) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" (click)="detail.set(null)" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="booking-detail-title" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()" tabindex="-1" class="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl" data-booking-detail>
            <div class="flex items-center justify-between mb-3">
              <h2 id="booking-detail-title" class="text-sm font-bold text-gray-900">Reserva #{{ b.id }}</h2>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" [class]="slotClass(b.status)">{{ statusLabel(b.status) }}</span>
            </div>
            <dl class="space-y-2 text-sm">
              <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Nombre</dt><dd class="text-gray-800" data-detail="name">{{ b.studentName || 'Sin nombre registrado' }}</dd></div>
              <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Correo</dt><dd class="break-words"><a [href]="'mailto:' + b.studentEmail" class="text-[#449d44] hover:underline" data-detail="email">{{ b.studentEmail }}</a></dd></div>
              <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Horario</dt><dd class="text-gray-800">{{ schedule(b) }}</dd></div>
              <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Propósito</dt><dd class="text-gray-800 break-words">{{ b.purpose }}</dd></div>
            </dl>
            <button type="button" (click)="detail.set(null)" class="mt-4 w-full rounded-lg border border-gray-200 py-2 text-sm text-gray-600 hover:bg-gray-50">Cerrar</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class CalendarPageComponent {
  data = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly ChevronDown = ChevronDown;
  readonly dayNames = DAY_NAMES;
  readonly canBook = this.auth.hasAnyRole(...SCREEN_ROLES.bookings);
  private readonly seesEveryone = this.auth.hasAnyRole('TECNICO', 'ADMIN');

  readonly now = signal(new Date());
  readonly monday = signal(weekStart(new Date()));
  readonly labId = signal(0);
  /** Recurso elegido; si no está en la lista (o no se eligió), se usa el primero. */
  readonly picked = signal(0);

  readonly resources = computed(() =>
    this.data
      .resources()
      .filter((r) => !this.labId() || r.labId === this.labId())
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  );
  readonly selected = computed(() => this.resources().find((r) => r.id === this.picked()) ?? this.resources()[0] ?? null);
  readonly resourceId = computed(() => this.selected()?.id ?? 0);

  /** Reserva cuya ficha está abierta. */
  readonly detail = signal<Booking | null>(null);

  @HostListener('document:keydown.escape')
  closeDetail(): void {
    this.detail.set(null);
  }

  // ---------- Desplegable de recursos con buscador ----------
  readonly open = signal(false);
  readonly term = signal('');
  /** Opción marcada con las flechas del teclado. */
  readonly active = signal(0);
  readonly matches = computed(() => this.resources().filter((r) => matchesText(this.term(), r.name)));
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  readonly week = computed(() => buildWeek(this.data.bookings(), this.resourceId(), this.monday(), this.now()));
  readonly hours = computed(() => this.week()[0].slots.map((s) => s.hour));
  readonly weekLabel = computed(() => `${formatDay(this.week()[0].date)} al ${formatDay(this.week()[6].date)}`);

  constructor() {
    // Al abrir el desplegable, se puede escribir de inmediato
    effect(() => this.box()?.nativeElement.focus());
    this.data.loadBookings();
    this.data.loadResources();
  }

  label(r: CatalogResource): string {
    return resourceLabel(r);
  }

  toggleList(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.term.set('');
    this.active.set(Math.max(0, this.resources().findIndex((r) => r.id === this.resourceId())));
    this.open.set(true);
  }

  closeList(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger()?.nativeElement.focus();
  }

  pick(id: number): void {
    this.picked.set(id);
    this.closeList();
  }

  onTerm(value: string): void {
    this.term.set(value);
    this.active.set(0);
  }

  onKey(event: KeyboardEvent): void {
    const count = this.matches().length;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeList();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const match = this.matches()[this.active()];
      if (match) this.pick(match.id);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count) {
      event.preventDefault();
      const next = (this.active() + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      this.active.set(next);
      const panel = (event.target as HTMLElement).parentElement?.parentElement;
      panel?.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' });
    }
  }

  /** Cierra la lista cuando el foco sale del desplegable. */
  onFocusOut(event: FocusEvent): void {
    const container = event.currentTarget as HTMLElement;
    if (!container.contains(event.relatedTarget as Node | null)) this.open.set(false);
  }

  onLab(id: number): void {
    this.labId.set(id);
  }

  moveWeek(delta: number): void {
    this.monday.set(addDays(this.monday(), 7 * delta));
    this.now.set(new Date());
  }

  goToWeek(monday: Date): void {
    this.now.set(new Date());
    this.monday.set(monday);
  }

  hourLabel(hour: number): string {
    return `${String(hour).padStart(2, '0')}:00`;
  }

  slotClass(status: BookingStatus): string {
    return SLOT_CLASSES[status] ?? 'bg-gray-100 text-gray-600';
  }

  /** El alumno solo ve quién reservó si la reserva es suya. */
  canSeeOwner(email: string): boolean {
    return this.seesEveryone || this.auth.currentUser?.()?.email?.toLowerCase() === email.toLowerCase();
  }

  slotText(slot: Slot): string {
    const b = slot.booking!;
    return this.canSeeOwner(b.studentEmail) ? b.studentName || b.studentEmail.split('@')[0] : 'Reservado';
  }

  statusLabel(status: BookingStatus): string {
    return STATUS_LABELS[status];
  }

  schedule(b: Booking): string {
    return `${formatDay(b.startTime.slice(0, 10))} ${b.startTime.slice(11, 16)}–${b.endTime.slice(11, 16)}`;
  }

  slotTitle(slot: Slot): string {
    const b = slot.booking!;
    const time = (iso: string) => iso.slice(11, 16);
    const day = formatDay(b.startTime.slice(0, 10));
    const owner = this.canSeeOwner(b.studentEmail) ? ` · #${b.id} · ${[b.studentName, b.studentEmail].filter(Boolean).join(' · ')}` : '';
    return `Ocupado ${day} ${time(b.startTime)}–${time(b.endTime)}${owner}`;
  }

  /** Abre "Nueva reserva" con el recurso, el día y la hora ya puestos. */
  book(slot: Slot): void {
    const day = parseIsoDate(slot.date);
    if (new Date(day.getFullYear(), day.getMonth(), day.getDate(), slot.hour) <= new Date()) {
      this.now.set(new Date()); // la hora pasó con la pantalla abierta
      return;
    }
    this.router.navigate(['/bookings'], {
      queryParams: { new: 1, resourceId: this.resourceId(), date: slot.date, start: this.hourLabel(slot.hour) },
    });
  }
}
