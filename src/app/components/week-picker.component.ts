import { Component, ElementRef, HostListener, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { LucideAngularModule, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-angular';
import { weekStart } from '../shared/availability';
import { formatDay, toIsoDate } from '../shared/report-range';

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Calendario desplegable en el que se elige una semana completa (de lunes a domingo). */
@Component({
  selector: 'app-week-picker',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    <div class="relative">
      <button #trigger type="button" (click)="toggle()" data-week-picker aria-haspopup="dialog" [attr.aria-expanded]="open()" class="flex items-center gap-2 border border-gray-200 bg-white rounded-lg px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 focus:outline-none focus:border-[#5cb85c]">
        <lucide-icon [img]="CalendarDays" size="14" class="text-gray-400" />
        <span>{{ rangeLabel() }}</span>
      </button>

      @if (open()) {
        <div role="dialog" aria-label="Elegir semana" tabindex="-1" (mousedown)="$event.preventDefault()" class="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
          <div class="flex items-center justify-between mb-2">
            <button type="button" (click)="moveMonth(-1)" aria-label="Mes anterior" class="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100">
              <lucide-icon [img]="ChevronLeft" size="14" />
            </button>
            <span class="text-sm font-semibold text-gray-800" data-month>{{ monthLabel() }}</span>
            <button type="button" (click)="moveMonth(1)" aria-label="Mes siguiente" class="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100">
              <lucide-icon [img]="ChevronRight" size="14" />
            </button>
          </div>

          <div class="grid grid-cols-7 text-center text-[10px] font-semibold text-gray-400 mb-1" aria-hidden="true">
            <span>Lu</span><span>Ma</span><span>Mi</span><span>Ju</span><span>Vi</span><span>Sá</span><span>Do</span>
          </div>

          @for (w of weeks(); track w.value) {
            <button
              type="button"
              (click)="pick(w.monday)"
              [attr.data-monday]="w.value"
              [attr.aria-label]="'Semana del ' + w.range"
              [attr.aria-pressed]="w.selected"
              class="grid grid-cols-7 w-full rounded-lg text-center text-xs my-0.5"
              [class]="w.selected ? 'bg-[#5cb85c] text-white' : 'text-gray-700 hover:bg-[#5cb85c]/15'"
            >
              @for (d of w.days; track d.value) {
                <span class="py-1.5" [class.opacity-40]="!d.inMonth" [class.font-bold]="d.isToday" [class.underline]="d.isToday">{{ d.day }}</span>
              }
            </button>
          }

          <button type="button" (click)="pickCurrent()" data-current-week class="mt-2 w-full rounded-lg border border-gray-200 py-1.5 text-xs font-semibold text-[#449d44] hover:bg-gray-50">
            Ir a esta semana
          </button>
        </div>
      }
    </div>
  `,
})
export class WeekPickerComponent {
  /** Lunes de la semana elegida. */
  readonly monday = input.required<Date>();
  readonly picked = output<Date>();

  readonly CalendarDays = CalendarDays;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  readonly open = signal(false);
  /** Primer día del mes que se muestra en el calendario. */
  private readonly month = signal(new Date());

  readonly rangeLabel = computed(() => `${formatDay(toIsoDate(this.monday()))} al ${formatDay(toIsoDate(addDays(this.monday(), 6)))}`);
  readonly monthLabel = computed(() => `${MONTHS[this.month().getMonth()]} ${this.month().getFullYear()}`);

  readonly weeks = computed(() => {
    const first = this.month();
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const today = toIsoDate(new Date());
    const selected = toIsoDate(this.monday());
    const weeks = [];
    for (let monday = weekStart(first); monday <= last; monday = addDays(monday, 7)) {
      const value = toIsoDate(monday);
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(monday, i);
        const iso = toIsoDate(date);
        return { value: iso, day: date.getDate(), inMonth: date.getMonth() === first.getMonth(), isToday: iso === today };
      });
      weeks.push({ value, monday, days, selected: value === selected, range: `${formatDay(value)} al ${formatDay(days[6].value)}` });
    }
    return weeks;
  });

  toggle(): void {
    if (!this.open()) {
      // Se abre en el mes que tiene la mayor parte de la semana elegida (el de su jueves)
      const thursday = addDays(this.monday(), 3);
      this.month.set(new Date(thursday.getFullYear(), thursday.getMonth(), 1));
    }
    this.open.update((v) => !v);
  }

  moveMonth(delta: number): void {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  pick(monday: Date): void {
    this.picked.emit(monday);
    this.close();
  }

  pickCurrent(): void {
    this.pick(weekStart(new Date()));
  }

  private close(): void {
    this.open.set(false);
    this.trigger()?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) this.close();
  }

  @HostListener('document:click', ['$event.target'])
  onDocumentClick(target: EventTarget | null): void {
    if (!this.host.nativeElement.contains(target as Node)) this.open.set(false);
  }
}
