import { Component, ElementRef, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService } from '../services/data.service';
import { ToastService } from '../services/toast.service';
import { buildReportPdf } from '../services/report-pdf';
import {
  RANGE_PRESETS,
  RangePreset,
  presetRange,
  rangeDetail,
  rangeLabel,
  toIsoDate,
  validateRange,
} from '../shared/report-range';
import {
  LucideAngularModule,
  Clock,
  TrendingUp,
  Activity,
  Download,
  LoaderCircle,
  CalendarRange,
} from 'lucide-angular';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions, ChartType } from 'chart.js';

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [CommonModule, BaseChartDirective, LucideAngularModule],
  template: `
    <div class="p-4 sm:p-8 space-y-6">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Reportería & Analítica</h1>
        </div>
        <button
          type="button"
          (click)="exportPdf()"
          [disabled]="exporting()"
          class="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors bg-white disabled:opacity-60 disabled:cursor-wait"
        >
          <lucide-icon [img]="exporting() ? LoaderCircle : Download" size="14" [class]="exporting() ? 'animate-spin' : ''" />
          {{ exporting() ? 'Generando PDF…' : 'Exportar PDF' }}
        </button>
      </div>

      <!-- Rango de fechas: filtra KPIs, gráficos, ranking y el PDF exportado -->
      <div class="bg-white border border-gray-200 rounded-xl p-3 shadow-sm space-y-3" data-range-filter>
        <div class="flex flex-wrap items-center gap-2">
          <lucide-icon [img]="CalendarRange" size="16" class="text-gray-400" />
          @for (p of presets; track p.id) {
            <button
              type="button"
              (click)="applyPreset(p.id)"
              [attr.aria-pressed]="range().preset === p.id"
              [class]="chipClass(range().preset === p.id)"
            >
              {{ p.label }}
            </button>
          }
          <button
            type="button"
            (click)="toggleCustom()"
            [attr.aria-pressed]="range().preset === 'custom'"
            [attr.aria-expanded]="customOpen()"
            [class]="chipClass(range().preset === 'custom' || customOpen())"
          >
            Personalizado
          </button>
          <span class="ml-auto text-xs text-gray-500">
            Período: <strong class="text-gray-700" data-range-detail>{{ periodDetail() }}</strong>
          </span>
        </div>

        @if (customOpen()) {
          <form class="flex flex-wrap items-end gap-3 border-t border-gray-100 pt-3" (submit)="applyCustom($event)" novalidate>
            <label class="text-xs text-gray-500 flex flex-col gap-1">
              Desde
              <input
                type="date"
                name="from"
                [value]="customFrom()"
                (input)="customFrom.set(inputValue($event)); customError.set(null)"
                [attr.max]="today()"
                [class]="dateInputClass()"
              />
            </label>
            <label class="text-xs text-gray-500 flex flex-col gap-1">
              Hasta
              <input
                type="date"
                name="to"
                [value]="customTo()"
                (input)="customTo.set(inputValue($event)); customError.set(null)"
                [attr.min]="customFrom() || null"
                [attr.max]="today()"
                [class]="dateInputClass()"
              />
            </label>
            <button
              type="submit"
              class="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#5cb85c] hover:bg-[#4cae4c] transition-colors"
            >
              Aplicar
            </button>
            @if (customError()) {
              <p class="w-full text-xs text-red-600" role="alert">{{ customError() }}</p>
            }
          </form>
        }
      </div>

      <div class="grid grid-cols-2 md:grid-cols-4 gap-6">
        @for (k of kpis(); track k.label) {
          <div class="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <div class="flex items-center justify-between mb-3">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center" [class]="k.color">
                <lucide-icon [img]="k.icon" size="16" />
              </div>
            </div>
            <p class="text-2xl font-bold text-gray-900">{{ k.value }}</p>
            <p class="text-xs text-gray-500 mt-0.5">{{ k.label }}</p>
          </div>
        }
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div class="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4 gap-2">
            <h3 class="font-semibold text-gray-900 text-sm">Reservas por {{ unitTitle() }}</h3>
            <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded">{{ periodLabel() }}</span>
          </div>
          @if (!hasSeries()) {
            <div class="h-[200px] flex items-center justify-center text-xs text-gray-400">Sin datos en el período</div>
          } @else {
            <div style="height: 200px;">
              <canvas baseChart [attr.data-pdf-title]="'Reservas por ' + unit()" [data]="reservasChartData()" [options]="reservasChartOptions" [type]="lineChartType"></canvas>
            </div>
          }
        </div>

        <div class="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-gray-900 text-sm">Tiempo de Ciclo (minutos, por {{ unit() }})</h3>
            <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded font-mono">SOLICITADA → DEVUELTA</span>
          </div>
          @if (!hasSeries()) {
            <div class="h-[200px] flex items-center justify-center text-xs text-gray-400">Sin datos en el período</div>
          } @else {
            <div style="height: 200px;">
              <canvas baseChart [attr.data-pdf-title]="'Tiempo de ciclo (minutos, por ' + unit() + ')'" data-pdf-subtitle="SOLICITADA → DEVUELTA" [data]="cicloChartData()" [options]="cicloChartOptions" [type]="barChartType"></canvas>
            </div>
          }
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div class="xl:col-span-2 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4 gap-2">
            <div>
              <h3 class="font-semibold text-gray-900 text-sm">Recursos Más Usados</h3>
              <p class="text-xs text-gray-400 mt-0.5">Unidades usadas: cada reserva cuenta una vez, al pasar a En Uso</p>
            </div>
            <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded">{{ periodLabel() }}</span>
          </div>
          @if (data.topResourcesView().length === 0) {
            <p class="text-xs text-gray-400">Sin datos en el período</p>
          } @else {
            <div class="space-y-3">
              @for (r of data.topResourcesView(); track r.name; let i = $index) {
                <div class="flex items-center gap-3">
                  <span class="text-xs font-bold text-gray-400 w-4 text-right">{{ i + 1 }}</span>
                  <div class="flex-1">
                    <div class="flex justify-between text-xs mb-1">
                      <span class="text-gray-700 font-medium">{{ r.name }}</span>
                      <span class="text-gray-500 font-semibold">{{ r.usos }} usos</span>
                    </div>
                    <div class="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div class="h-full rounded-full"
                           [style.width.%]="(r.usos / maxTopUsos()) * 100"
                           [style.background]="topResourceColor(i)">
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <div class="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4 gap-2">
            <h3 class="font-semibold text-gray-900 text-sm">Distribución de Estados</h3>
            <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded">{{ periodLabel() }}</span>
          </div>
          @if (data.statusDistribution().length === 0) {
            <p class="text-xs text-gray-400">Sin reservas creadas en el período</p>
          } @else {
            <div style="height: 160px;">
              <canvas baseChart [data]="estadosChartData()" [options]="estadosChartOptions" [type]="doughnutChartType"></canvas>
            </div>
            <div class="space-y-1.5 mt-2">
              @for (e of data.statusDistribution(); track e.name) {
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <div class="w-2.5 h-2.5 rounded-full" [style.background]="e.color"></div>
                    <span class="text-xs text-gray-600">{{ statusLabel(e.name) }}</span>
                  </div>
                  <span class="text-xs font-semibold text-gray-700">{{ e.value }}</span>
                </div>
              }
            </div>
          }
        </div>
      </div>

      <p class="text-xs text-gray-400 font-mono">GET /api/report/kpis · /top-resources · /cycle-time ?from={{ range().from }}&amp;to={{ range().to }} · Kafka topics: bookings.events, audit.timeline</p>
    </div>
  `,
})
export class ReportsPageComponent {
  private dataService = inject(DataService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly Clock = Clock;
  readonly LoaderCircle = LoaderCircle;
  exporting = signal(false);
  readonly TrendingUp = TrendingUp;
  readonly Activity = Activity;
  readonly Download = Download;
  readonly CalendarRange = CalendarRange;

  data = this.dataService;

  // ---------- Rango de fechas ----------
  readonly presets = RANGE_PRESETS;
  readonly range = this.dataService.reportRange;
  readonly periodLabel = computed(() => rangeLabel(this.range()));
  readonly periodDetail = computed(() => rangeDetail(this.range()));
  /** Fecha de hoy (YYYY-MM-DD): tope de los inputs de fecha. */
  readonly today = signal(toIsoDate(new Date()));
  readonly customOpen = signal(false);
  readonly customFrom = signal('');
  readonly customTo = signal('');
  readonly customError = signal<string | null>(null);

  /** 'hora' o 'día' según el largo del rango (lo decide DataService.reportSeries). */
  readonly unit = computed(() => (this.dataService.reportSeries().granularity === 'hour' ? 'hora' : 'día'));
  readonly unitTitle = computed(() => (this.unit() === 'hora' ? 'Hora' : 'Día'));
  /** Hay algo que graficar en el período (si no, se muestra el estado vacío y el PDF no lleva esos gráficos). */
  readonly hasSeries = computed(() =>
    this.dataService.reportSeries().points.some((p) => p.bookingsCount > 0 || p.avgCycleMinutes != null)
  );

  applyPreset(preset: Exclude<RangePreset, 'custom'>): void {
    this.customOpen.set(false);
    this.customError.set(null);
    this.today.set(toIsoDate(new Date()));
    this.dataService.setReportRange(presetRange(preset));
  }

  toggleCustom(): void {
    const open = !this.customOpen();
    this.customOpen.set(open);
    this.customError.set(null);
    if (open) {
      // Parte del rango vigente para que solo haya que ajustar lo que cambia
      this.today.set(toIsoDate(new Date()));
      this.customFrom.set(this.range().from);
      this.customTo.set(this.range().to);
    }
  }

  applyCustom(event?: Event): void {
    event?.preventDefault();
    const from = this.customFrom();
    const to = this.customTo();
    const error = validateRange(from, to);
    this.customError.set(error);
    if (error) return;
    this.customOpen.set(false);
    this.dataService.setReportRange({ preset: 'custom', from, to });
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  chipClass(active: boolean): string {
    const base = 'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors';
    return active
      ? `${base} bg-[#5cb85c] border-[#5cb85c] text-white`
      : `${base} bg-white border-gray-200 text-gray-600 hover:bg-gray-50`;
  }

  dateInputClass(): string {
    const base = 'border rounded-lg px-2 py-1.5 text-sm text-gray-700 focus:outline-none focus:ring-2';
    return this.customError()
      ? `${base} border-red-400 bg-red-50 focus:ring-red-200`
      : `${base} border-gray-200 focus:ring-[#5cb85c]/30`;
  }

  readonly lineChartType: ChartType = 'line';
  readonly barChartType: ChartType = 'bar';
  readonly doughnutChartType: ChartType = 'doughnut';

  kpis = computed(() => {
    const k = this.dataService.reportKpis();
    return [
      { label: 'Reservas Solicitadas', value: `${k.totalReservas}`, icon: Activity, color: 'bg-green-50 text-[#5cb85c]' },
      { label: 'Tasa Aprobación', value: `${k.tasaAprobacion}%`, icon: TrendingUp, color: 'bg-blue-50 text-blue-600' },
      { label: 'Tiempo de Ciclo Prom.', value: `${k.tiempoCicloPromedio}h`, icon: Clock, color: 'bg-yellow-50 text-yellow-600' },
      { label: 'Tasa Cancelación', value: `${k.tasaCancelacion}%`, icon: Activity, color: 'bg-purple-50 text-purple-600' },
    ];
  });

  maxTopUsos = computed(() => this.dataService.topResourcesView()[0]?.usos ?? 1);

  statusLabel(s: string): string {
    const labels: Record<string, string> = {
      SOLICITADA: 'Solicitada',
      APROBADA: 'Aprobada',
      EN_PREPARACION: 'En Preparación',
      EN_USO: 'En Uso',
      DEVUELTA: 'Devuelta',
      CANCELADA: 'Cancelada',
    };
    return labels[s] ?? s;
  }

  reservasChartData = computed<ChartConfiguration['data']>(() => {
    const sorted = this.dataService.reportSeries().points;
    return {
      labels: sorted.map((d) => d.label),
      datasets: [
        {
          label: 'Reservas',
          data: sorted.map((d) => d.bookingsCount),
          borderColor: '#5cb85c',
          backgroundColor: 'rgba(92,184,92,0.1)',
          borderWidth: 2,
          tension: 0.3,
          pointRadius: sorted.length > 60 ? 0 : 3,
          pointBackgroundColor: '#5cb85c',
        },
      ],
    };
  });

  reservasChartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { font: { size: 11 } } },
      tooltip: { bodyFont: { size: 11 } },
    },
    scales: {
      x: { ticks: { font: { size: 10 }, color: '#9ca3af' }, grid: { color: '#f0f0f0' } },
      y: { ticks: { font: { size: 10 }, color: '#9ca3af' }, grid: { color: '#f0f0f0' } },
    },
  };

  cicloChartData = computed<ChartConfiguration['data']>(() => {
    const sorted = this.dataService.reportSeries().points;
    return {
      labels: sorted.map((d) => d.label),
      datasets: [
        {
          label: 'Ciclo (min)',
          data: sorted.map((d) => d.avgCycleMinutes ?? 0),
          backgroundColor: '#60a5fa',
          borderRadius: 4,
        },
      ],
    };
  });

  cicloChartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        bodyFont: { size: 11 },
        callbacks: { label: (c) => `${c.raw} min` },
      },
    },
    scales: {
      x: { ticks: { font: { size: 10 }, color: '#9ca3af' }, grid: { color: '#f0f0f0' } },
      y: {
        ticks: { font: { size: 10 }, color: '#9ca3af', callback: (v) => `${v} min` },
        grid: { color: '#f0f0f0' },
      },
    },
  };

  estadosChartData = computed<ChartConfiguration['data']>(() => ({
    labels: this.dataService.statusDistribution().map((e) => this.statusLabel(e.name)),
    datasets: [
      {
        data: this.dataService.statusDistribution().map((e) => e.value),
        backgroundColor: this.dataService.statusDistribution().map((e) => e.color),
        borderColor: '#fff',
        borderWidth: 2,
        cutout: '55%',
      },
    ],
  }));

  estadosChartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { bodyFont: { size: 11 } },
    },
  };

  /**
   * Exporta a PDF los KPIs y todos los gráficos de la página, con el rango de fechas elegido (los gráficos ya están
   * filtrados, así que el PDF muestra lo mismo que la pantalla). Los gráficos de Chart.js se copian como imagen desde su
   * canvas (marcados con data-pdf-title); el ranking y la distribución se dibujan en el PDF. jsPDF se carga recién aquí.
   */
  async exportPdf(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const { jsPDF } = await import('jspdf');
      const canvases = Array.from(this.host.nativeElement.querySelectorAll<HTMLCanvasElement>('canvas[data-pdf-title]'));
      const range = this.range();
      const doc = buildReportPdf(jsPDF, {
        generatedAt: new Date(),
        period: this.periodDetail(),
        kpis: this.kpis().map((k) => ({ label: k.label, value: k.value })),
        charts: canvases
          .filter((c) => c.width > 0 && c.height > 0)
          .map((c) => ({
            title: c.dataset['pdfTitle']!,
            subtitle: c.dataset['pdfSubtitle'],
            image: c.toDataURL('image/png'),
            aspect: c.width / c.height,
          })),
        topResources: this.dataService.topResourcesView(),
        statusDistribution: this.dataService
          .statusDistribution()
          .map((e) => ({ label: this.statusLabel(e.name), value: e.value, color: e.color })),
      });
      // AAAAMMDDHHmm en hora local
      const now = new Date();
      const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()]
        .map((n) => String(n).padStart(2, '0'))
        .join('');
      this.download(doc, `reporte-campuslab-${range.from}-a-${range.to}-${stamp}.pdf`);
      this.toast.success('Reporte PDF generado.');
    } catch (err) {
      console.error('Error al generar el PDF:', err);
      this.toast.error('No se pudo generar el PDF.');
    } finally {
      this.exporting.set(false);
    }
  }

  /** Descarga el archivo (separado para poder simularlo en las pruebas). */
  download(doc: { save(filename: string): unknown }, filename: string): void {
    doc.save(filename);
  }

  topResourceColor(i: number): string {
    return `hsl(${132 - i * 12}, 55%, ${55 - i * 3}%)`;
  }
}

