import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';
import { CatalogResource, StockAdjustRequest } from '../models';
import { StockHistoryComponent } from './stock-history.component';

type Mode = 'add' | 'remove' | 'count';
const NEW_UNITS = 'Unidades nuevas';
const WRITE_OFF = 'Baja definitiva';
const REASONS: Record<Mode, string[]> = {
  add: ['Reposición', NEW_UNITS, 'Devolución de material', 'Corrección de inventario'],
  remove: ['Consumo en práctica', 'Daño o pérdida', WRITE_OFF, 'Corrección de inventario'],
  count: [],
};

/**
 * Modal de stock de un equipo o insumo: agregar, retirar o registrar un conteo físico, con su motivo, y ver el
 * historial. Valida lo mismo que ms-campuslab-catalog (el disponible queda entre 0 y la cantidad total, que solo sube
 * con unidades nuevas y solo baja con una baja definitiva) para no enviar algo que el backend va a rechazar. Enter acepta y Esc cancela.
 */
@Component({
  selector: 'app-adjust-stock-modal',
  standalone: true,
  imports: [LucideAngularModule, StockHistoryComponent],
  host: { '(document:keydown.escape)': 'dismissed.emit()' },
  template: `
    <div class="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-stock-title"
        class="bg-white rounded-2xl shadow-2xl w-full max-w-sm"
      >
        <div class="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-gray-100">
          <div class="min-w-0">
            <h2 id="adjust-stock-title" class="font-bold text-gray-900">Ajustar stock</h2>
            <p class="text-xs text-gray-500 mt-0.5 truncate" [title]="resource().name">{{ resource().name }}</p>
          </div>
          <button type="button" (click)="dismissed.emit()" aria-label="Cerrar" class="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-lg">
            <lucide-icon [img]="X" size="18" />
          </button>
        </div>

        <div class="flex gap-1 px-6 pt-3" role="group" aria-label="Sección">
          <button type="button" (click)="history.set(false)" [attr.aria-pressed]="!history()" data-tab="adjust" [class]="tabClass(!history())">Ajustar</button>
          <button type="button" (click)="history.set(true)" [attr.aria-pressed]="history()" data-tab="history" [class]="tabClass(history())">Historial</button>
        </div>

        @if (history()) {
          <div class="px-6 py-4">
            <app-stock-history [resourceId]="resource().id" />
          </div>
        } @else {
          <form (submit)="$event.preventDefault(); submit()" class="px-6 py-4 space-y-3" novalidate>
            <p class="text-xs text-gray-500" data-current>
              Disponible ahora: <span class="font-semibold text-gray-800">{{ available() }}</span> de {{ total() }}{{ unit() }}
              @if (threshold() !== null) { · mínimo {{ threshold() }} }
            </p>

            <div class="grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1" role="group" aria-label="Acción">
              @for (m of modes; track m.id) {
                <button type="button" (click)="setMode(m.id)" [attr.aria-pressed]="mode() === m.id" [attr.data-mode]="m.id" class="rounded-md py-1.5 text-xs font-semibold" [class]="mode() === m.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'">
                  {{ m.label }}
                </button>
              }
            </div>

            <div>
              <label for="adjust-stock-delta" class="block text-xs font-semibold text-gray-600 mb-1.5">
                {{ mode() === 'count' ? 'Cuántas unidades hay realmente' : mode() === 'add' ? 'Cantidad a agregar' : 'Cantidad a retirar' }}
              </label>
              <input
                #deltaInput
                id="adjust-stock-delta"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                maxlength="6"
                placeholder="Ej: 5"
                [value]="value()"
                (input)="onInput(deltaInput)"
                [attr.aria-invalid]="!!error()"
                aria-describedby="adjust-stock-help"
                class="w-full border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none"
                [class]="error() ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-200 bg-gray-50 focus:border-[#5cb85c]'"
              />
              @if (mode() !== 'count') {
                <div class="flex flex-wrap gap-1.5 mt-1.5">
                  @for (n of quick; track n) {
                    <button type="button" (click)="addQuick(n)" [attr.data-quick]="n" class="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-600 hover:bg-gray-50">+{{ n }}</button>
                  }
                  @if (mode() === 'add' && total() > available()) {
                    <button type="button" (click)="fillToTotal()" data-fill class="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-semibold text-gray-600 hover:bg-gray-50">Reponer hasta el total</button>
                  }
                </div>
              }
              <p id="adjust-stock-help" class="text-[11px] mt-1.5" data-help [class]="error() ? 'text-red-600' : 'text-gray-400'">
                @if (error(); as e) {
                  {{ e }}
                } @else if (result() !== null) {
                  Quedará: <span class="font-semibold text-gray-700">{{ result() }}</span> de {{ newTotal() }}{{ unit() }}
                } @else {
                  Solo números enteros.
                }
              </p>
              @if (raisesTotal()) {
                <p class="text-[11px] mt-1 text-blue-700" data-raises-total>La cantidad total subirá de {{ total() }} a {{ newTotal() }}.</p>
              }
              @if (lowersTotal()) {
                <p class="text-[11px] mt-1 text-red-700" data-lowers-total>La cantidad total bajará de {{ total() }} a {{ newTotal() }}. Las unidades dadas de baja no se reponen.</p>
              }
              @if (lowAfter()) {
                <p class="text-[11px] mt-1 text-amber-700" data-low>Quedará en el stock mínimo ({{ threshold() }}) o por debajo.</p>
              }
            </div>

            @if (mode() !== 'count') {
              <div>
                <label for="adjust-stock-reason" class="block text-xs font-semibold text-gray-600 mb-1.5">Motivo</label>
                <select id="adjust-stock-reason" [value]="reason()" (change)="reason.set($any($event.target).value)" class="w-full border border-gray-200 bg-gray-50 rounded-lg px-3 py-2 text-sm">
                  <option value="">Elige un motivo…</option>
                  @for (r of reasons(); track r) {
                    <option [value]="r" [selected]="reason() === r">{{ r }}</option>
                  }
                </select>
              </div>
            }

            <div>
              <label for="adjust-stock-note" class="block text-xs font-semibold text-gray-600 mb-1.5">Nota (opcional)</label>
              <input id="adjust-stock-note" type="text" maxlength="200" [value]="note()" (input)="note.set($any($event.target).value)" placeholder="Ej: factura 1234" class="w-full border border-gray-200 bg-gray-50 rounded-lg px-3 py-2 text-sm" />
            </div>

            <div class="flex gap-3 pt-2">
              <button
                type="button"
                (click)="dismissed.emit()"
                class="flex-1 border border-gray-200 text-gray-600 rounded-lg px-4 py-2 text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="!canSubmit()"
                class="flex-1 bg-[#5cb85c] hover:bg-[#449d44] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
              >
                {{ submitting() ? 'Guardando…' : 'Aceptar' }}
              </button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
})
export class AdjustStockModalComponent {
  readonly X = X;

  resource = input.required<CatalogResource>();
  /** Mientras el padre espera la respuesta del backend. */
  submitting = input(false);

  dismissed = output<void>();
  confirm = output<StockAdjustRequest>();

  readonly modes: { id: Mode; label: string }[] = [
    { id: 'add', label: 'Agregar' },
    { id: 'remove', label: 'Retirar' },
    { id: 'count', label: 'Conteo físico' },
  ];
  readonly quick = [1, 5, 10];

  history = signal(false);
  mode = signal<Mode>('add');
  /** Texto del input, ya filtrado: solo dígitos. */
  value = signal('');
  reason = signal('');
  note = signal('');

  private deltaInput = viewChild<ElementRef<HTMLInputElement>>('deltaInput');

  available = computed(() => this.resource().quantityAvailable ?? 0);
  total = computed(() => this.resource().quantityTotal ?? 0);
  threshold = computed(() => this.resource().reorderThreshold ?? null);
  unit = computed(() => (this.resource().unitOfMeasure ? ` ${this.resource().unitOfMeasure}` : ''));
  reasons = computed(() => REASONS[this.mode()]);

  /** Lo que se suma (o resta) al disponible; null si todavía no hay número. */
  delta = computed(() => {
    if (this.value() === '') return null;
    const n = Number(this.value());
    if (this.mode() === 'count') return n - this.available();
    return this.mode() === 'add' ? n : -n;
  });
  result = computed(() => (this.delta() === null ? null : this.available() + this.delta()!));
  /** Unidades nuevas: lo agregado suma al disponible y también al total. */
  raisesTotal = computed(() => this.mode() === 'add' && this.reason() === NEW_UNITS && (this.delta() ?? 0) > 0);

  /** Baja definitiva: las unidades retiradas dejan de contar en el total. */
  lowersTotal = computed(() => this.mode() === 'remove' && this.reason() === WRITE_OFF && !this.error() && this.delta() !== null);
  newTotal = computed(() => {
    if (this.raisesTotal()) return this.total() + this.delta()!;
    return this.lowersTotal() ? this.total() + this.delta()! : this.total();
  });

  error = computed<string | null>(() => {
    const d = this.delta();
    const r = this.result();
    if (d === null || r === null) return null;
    if (d === 0) {
      return this.mode() === 'count'
        ? 'El conteo coincide con lo disponible: no hay nada que ajustar.'
        : 'Ingresa un número distinto de 0.';
    }
    if (r < 0) return `No puedes restar más de lo disponible (${this.available()}).`;
    if (r > this.total() && !this.raisesTotal()) {
      const hint = this.mode() === 'add' ? ' Si son unidades nuevas, elige el motivo «Unidades nuevas».' : '';
      return `El disponible no puede superar la cantidad total (${this.total()}).${hint}`;
    }
    return null;
  });

  lowAfter = computed(() => {
    const t = this.threshold();
    return t !== null && this.result() !== null && !this.error() && this.result()! <= t;
  });

  private reasonText = computed(() => (this.mode() === 'count' ? 'Conteo físico' : this.reason()));
  canSubmit = computed(() => this.delta() !== null && !this.error() && !!this.reasonText() && !this.submitting());

  constructor() {
    afterNextRender(() => this.deltaInput()?.nativeElement.focus());
  }

  setMode(mode: Mode): void {
    this.mode.set(mode);
    this.value.set('');
    this.reason.set('');
  }

  /** Filtra lo escrito o pegado: deja solo dígitos. */
  onInput(el: HTMLInputElement): void {
    const clean = el.value.replace(/\D/g, '');
    el.value = clean;
    this.value.set(clean);
  }

  addQuick(n: number): void {
    this.value.set(String(Number(this.value() || 0) + n));
  }

  fillToTotal(): void {
    this.value.set(String(this.total() - this.available()));
  }

  submit(): void {
    if (!this.canSubmit()) return;
    const note = [this.reasonText(), this.note().trim()].filter(Boolean).join(' · ');
    this.confirm.emit({
      delta: this.delta()!,
      note,
      ...(this.raisesTotal() ? { increaseTotal: true } : {}),
      ...(this.lowersTotal() ? { decreaseTotal: true } : {}),
    });
  }

  tabClass(active: boolean): string {
    const base = 'px-3 py-1 rounded-md text-xs font-semibold';
    return active ? `${base} bg-[#5cb85c] text-white` : `${base} text-gray-500 hover:bg-gray-100`;
  }
}
