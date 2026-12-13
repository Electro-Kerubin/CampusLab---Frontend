import { Component, OnInit, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DataService } from '../services/data.service';
import { StockMovement, StockMovementType } from '../models';

const TYPE_LABELS: Record<StockMovementType, string> = {
  ENTRADA: 'Entrada',
  SALIDA: 'Salida',
  RESERVA: 'Reserva',
  DEVOLUCION: 'Devolución',
  AJUSTE: 'Ajuste',
};

/** Movimientos de stock de un recurso, del más reciente al más antiguo. */
@Component({
  selector: 'app-stock-history',
  standalone: true,
  imports: [DatePipe],
  template: `
    @if (error()) {
      <p class="py-6 text-center text-sm text-red-600" role="alert">No se pudo cargar el historial.</p>
    } @else if (movements() === null) {
      <p class="py-6 text-center text-sm text-gray-400">Cargando…</p>
    } @else {
      <ul class="divide-y divide-gray-100 max-h-80 overflow-y-auto">
        @for (m of movements(); track m.id) {
          <li class="flex items-start gap-3 py-2 text-xs" data-movement>
            <span class="w-12 shrink-0 text-right font-mono font-bold" [class]="m.quantity > 0 ? 'text-green-700' : 'text-red-600'">
              {{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-gray-800 break-words">
                {{ label(m.movementType) }}{{ m.referenceBookingId ? ' · reserva #' + m.referenceBookingId : '' }}{{ m.note ? ' · ' + m.note : '' }}
              </p>
              <p class="text-[10px] text-gray-400">{{ m.occurredAt | date: 'dd-MM-yyyy HH:mm' }} · {{ m.performedBy || 'Sin autor registrado' }}</p>
            </div>
          </li>
        } @empty {
          <li class="py-6 text-center text-sm text-gray-400">Este recurso todavía no tiene movimientos.</li>
        }
      </ul>
    }
  `,
})
export class StockHistoryComponent implements OnInit {
  private data = inject(DataService);

  readonly resourceId = input.required<number>();
  readonly movements = signal<StockMovement[] | null>(null);
  readonly error = signal(false);

  ngOnInit(): void {
    this.data.stockMovements(this.resourceId()).subscribe({
      next: (list) => this.movements.set(list ?? []),
      error: (err) => {
        console.error('Error al cargar el historial de stock:', err);
        this.error.set(true);
      },
    });
  }

  label(type: StockMovementType): string {
    return TYPE_LABELS[type] ?? type;
  }
}
