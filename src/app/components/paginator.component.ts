import { Component, computed, input, output } from '@angular/core';
import { LucideAngularModule, ChevronLeft, ChevronRight } from 'lucide-angular';

/** Botones de página: primera, última y las vecinas de la actual; null = "…". Ej.: 1 … 4 5 6 … 29 */
export function pageButtons(current: number, total: number): (number | null)[] {
  const wanted = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] === 2) out.push(p - 1); // un solo número escondido: se muestra en vez de "…"
    else if (i > 0 && p - sorted[i - 1] > 2) out.push(null);
    out.push(p);
  });
  return out;
}

/** Pie de tabla: filas por página, rango visible y navegación. La página la controla el componente padre. */
@Component({
  selector: 'app-paginator',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    <nav class="flex items-center justify-between flex-wrap gap-3 px-4 py-3 border-t border-gray-100 text-xs text-gray-500" aria-label="Paginación">
      <div class="flex items-center gap-2">
        <label class="flex items-center gap-2">
          Filas por página
          <select
            class="border border-gray-200 rounded-md pl-2 pr-7 py-1 bg-white text-gray-600 cursor-pointer"
            (change)="onSize($event)"
          >
            @for (n of pageSizes(); track n) {
              <option [value]="n" [selected]="n === pageSize()">{{ n }}</option>
            }
          </select>
        </label>
        <span data-range>{{ rangeLabel() }}</span>
      </div>

      <div class="flex items-center gap-1">
        <button
          type="button"
          (click)="pageChange.emit(page() - 1)"
          [disabled]="page() <= 1"
          aria-label="Página anterior"
          class="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <lucide-icon [img]="ChevronLeft" size="14" />
        </button>
        @for (p of buttons(); track $index) {
          @if (p === null) {
            <span class="px-1.5 text-gray-400" aria-hidden="true">…</span>
          } @else {
            <button
              type="button"
              (click)="pageChange.emit(p)"
              [attr.aria-current]="p === page() ? 'page' : null"
              [attr.aria-label]="'Página ' + p"
              class="min-w-[28px] h-7 px-2 rounded-md font-medium transition-colors"
              [class]="p === page() ? 'bg-[#5cb85c] text-white' : 'text-gray-600 hover:bg-gray-100'"
            >
              {{ p }}
            </button>
          }
        }
        <button
          type="button"
          (click)="pageChange.emit(page() + 1)"
          [disabled]="page() >= totalPages()"
          aria-label="Página siguiente"
          class="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <lucide-icon [img]="ChevronRight" size="14" />
        </button>
      </div>
    </nav>
  `,
})
export class PaginatorComponent {
  readonly total = input.required<number>();
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly pageSizes = input<readonly number[]>([10, 25, 50]);
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly buttons = computed(() => pageButtons(this.page(), this.totalPages()));
  readonly rangeLabel = computed(() => {
    if (!this.total()) return '0 de 0';
    const start = (this.page() - 1) * this.pageSize() + 1;
    return `${start}–${Math.min(start + this.pageSize() - 1, this.total())} de ${this.total()}`;
  });

  onSize(event: Event): void {
    this.pageSizeChange.emit(Number((event.target as HTMLSelectElement).value));
  }
}
