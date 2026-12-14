import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DataService } from '../services/data.service';
import { ToastService } from '../services/toast.service';
import { Booking, BookingStatus } from '../models';
import { formatDay, toIsoDate } from '../shared/report-range';

interface ScanAction {
  /** Estado al que pasa la reserva; null si no hay nada que hacer. */
  next: BookingStatus | null;
  label: string;
  message: string;
  /** Se puede cancelar mientras el equipo no se haya entregado. */
  canCancel: boolean;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  SOLICITADA: 'Solicitada',
  APROBADA: 'Aprobada',
  EN_PREPARACION: 'En preparación',
  EN_USO: 'En uso',
  DEVUELTA: 'Devuelta',
  CANCELADA: 'Cancelada',
};

/** Qué puede hacer el técnico con la reserva escaneada en este momento. */
export function scanAction(b: Booking, now: Date): ScanAction {
  const canCancel = b.status === 'SOLICITADA' || b.status === 'APROBADA' || b.status === 'EN_PREPARACION';
  const none = (message: string): ScanAction => ({ next: null, label: '', message, canCancel });
  const step = (next: BookingStatus, label: string, message = ''): ScanAction => ({ next, label, message, canCancel });
  if (b.status === 'CANCELADA') return none('La reserva fue cancelada: no se entrega nada.');
  if (b.status === 'DEVUELTA') return none('La reserva ya fue devuelta.');

  const late = new Date(b.endTime).getTime() < now.getTime();
  if (b.status === 'EN_USO') return step('DEVUELTA', 'Recibir devolución', late ? 'Devolución atrasada.' : '');
  if (late) return none('El horario de la reserva ya pasó.');
  // Aprobar no entrega nada todavía: se puede hacer antes del día reservado
  if (b.status === 'SOLICITADA') return step('APROBADA', 'Aprobar', 'La reserva todavía no está aprobada.');
  const day = b.startTime.slice(0, 10);
  if (day > toIsoDate(now)) return none(`La reserva es para el ${formatDay(day)}, no para hoy.`);
  return b.status === 'APROBADA' ? step('EN_PREPARACION', 'Marcar en preparación') : step('EN_USO', 'Entregar');
}

@Component({
  selector: 'app-scan-result-page',
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: `
    <div class="p-4 sm:p-8 max-w-md mx-auto space-y-4">
      <h1 class="text-xl font-bold text-gray-900">Reserva #{{ id() }}</h1>

      @if (loading()) {
        <p class="text-sm text-gray-500">Buscando la reserva…</p>
      } @else if (booking(); as b) {
        <div class="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-700" data-status>{{ statusLabel(b.status) }}</span>
          <dl class="text-sm space-y-2">
            <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Recurso</dt><dd class="text-gray-800 break-words">{{ b.resourceNombre || 'Recurso #' + b.resourceId }}</dd></div>
            <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Solicitante</dt><dd class="text-gray-800 break-words">@if (b.studentName) {<span class="block font-semibold">{{ b.studentName }}</span>}{{ b.studentEmail }}</dd></div>
            <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Horario</dt><dd class="text-gray-800">{{ b.startTime | date: 'dd-MM-yyyy HH:mm' }} – {{ b.endTime | date: 'HH:mm' }}</dd></div>
            <div><dt class="text-[10px] uppercase font-semibold text-gray-400">Propósito</dt><dd class="text-gray-800 break-words">{{ b.purpose }}</dd></div>
          </dl>
          @if (action(); as a) {
            @if (a.message) {
              <p class="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800" role="status">{{ a.message }}</p>
            }
            @if (a.next) {
              <button type="button" (click)="advance(a.next)" [disabled]="saving()" data-action class="w-full bg-[#5cb85c] hover:bg-[#449d44] disabled:opacity-60 text-white rounded-lg py-3 text-sm font-semibold">
                {{ saving() ? 'Guardando…' : a.label }}
              </button>
            }
            @if (a.canCancel) {
              @if (confirmingCancel()) {
                <p class="text-xs text-red-700 text-center">¿Cancelar la reserva? No se puede deshacer.</p>
                <div class="flex gap-2">
                  <button type="button" (click)="confirmingCancel.set(false)" [disabled]="saving()" class="flex-1 border border-gray-200 rounded-lg py-2 text-sm text-gray-600 hover:bg-gray-50">No, volver</button>
                  <button type="button" (click)="advance('CANCELADA')" [disabled]="saving()" data-confirm-cancel class="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-semibold">Sí, cancelar</button>
                </div>
              } @else {
                <button type="button" (click)="confirmingCancel.set(true)" [disabled]="saving()" data-cancel class="w-full border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-60 rounded-lg py-2.5 text-sm font-semibold">
                  Cancelar reserva
                </button>
              }
            }
          }
        </div>
      } @else {
        <div class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error() }}</div>
      }

      <a routerLink="/scan" class="block text-center text-sm text-[#449d44] font-medium">Escanear otra reserva</a>
    </div>
  `,
})
export class ScanResultPageComponent {
  private data = inject(DataService);
  private toast = inject(ToastService);

  /** Parámetro :id de la ruta. */
  readonly id = input.required<string>();
  readonly booking = signal<Booking | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmingCancel = signal(false);
  readonly error = signal('');
  readonly action = computed(() => {
    const b = this.booking();
    return b ? scanAction(b, new Date()) : null;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  statusLabel(s: BookingStatus): string {
    return STATUS_LABELS[s];
  }

  private load(raw: string): void {
    this.booking.set(null);
    this.loading.set(true);
    this.confirmingCancel.set(false);
    const id = Number(raw);
    if (!Number.isInteger(id) || id <= 0) {
      this.fail('El número de reserva no es válido.');
      return;
    }
    this.data.getBooking(id).subscribe({
      next: (b) => {
        if (this.id() !== raw) return;
        this.booking.set(b);
        this.loading.set(false);
      },
      error: (err) => this.fail(err?.status === 404 ? 'No existe una reserva con ese número.' : 'No se pudo consultar la reserva.'),
    });
  }

  private fail(message: string): void {
    this.error.set(message);
    this.loading.set(false);
  }

  advance(next: BookingStatus): void {
    const b = this.booking();
    if (!b || this.saving()) return;
    this.saving.set(true);
    this.data.updateBookingStatus(b.id, next).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.confirmingCancel.set(false);
        this.booking.set(updated);
        this.toast.success(`La reserva #${b.id} pasó a "${this.statusLabel(updated.status)}".`);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(`Reserva #${b.id}: ${err?.error?.message || 'no se pudo cambiar el estado.'}`);
        this.load(this.id()); // otra persona pudo cambiarla: se vuelve a leer
      },
    });
  }
}
