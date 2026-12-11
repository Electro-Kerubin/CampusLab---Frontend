import { Component, ElementRef, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService } from '../services/data.service';
import { ToastService } from '../services/toast.service';
import { buildReportPdf } from '../services/report-pdf';
import {
  LucideAngularModule,
  Clock,
  TrendingUp,
  Activity,
  Download,
  LoaderCircle,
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
          <h3 class="font-semibold text-gray-900 text-sm mb-4">Reservas por Hora (últimas 24h)</h3>
          @if (data.hourlyMetrics().length === 0) {
            <div class="h-[200px] flex items-center justify-center text-xs text-gray-400">Sin datos en las últimas 24h</div>
          } @else {
            <div style="height: 200px;">
              <canvas baseChart data-pdf-title="Reservas por hora (últimas 24h)" [data]="reservasChartData()" [options]="reservasChartOptions" [type]="lineChartType"></canvas>
            </div>
          }
        </div>

        <div class="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <h3 class="font-semibold text-gray-900 text-sm">Tiempo de Ciclo (minutos, por hora)</h3>
            <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded font-mono">SOLICITADA → DEVUELTA</span>
          </div>
          @if (data.hourlyMetrics().length === 0) {
            <div class="h-[200px] flex items-center justify-center text-xs text-gray-400">Sin datos en las últimas 24h</div>
          } @else {
            <div style="height: 200px;">
              <canvas baseChart data-pdf-title="Tiempo de ciclo (minutos, por hora)" data-pdf-subtitle="SOLICITADA → DEVUELTA" [data]="cicloChartData()" [options]="cicloChartOptions" [type]="barChartType"></canvas>
            </div>
          }
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div class="xl:col-span-2 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h3 class="font-semibold text-gray-900 text-sm mb-4">Recursos Más Usados (últimos 7 días)</h3>
          @if (data.topResourcesView().length === 0) {
            <p class="text-xs text-gray-400">Sin datos en los últimos 7 días</p>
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
          <h3 class="font-semibold text-gray-900 text-sm mb-4">Distribución de Estados</h3>
          @if (data.statusDistribution().length === 0) {
            <p class="text-xs text-gray-400">Sin reservas cargadas todavía</p>
          } @else {
            <div style="height: 160px;">
              <canvas baseChart data-pdf-title="Distribución de estados (gráfico)" [data]="estadosChartData()" [options]="estadosChartOptions" [type]="doughnutChartType"></canvas>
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

      <p class="text-xs text-gray-400 font-mono">GET /api/report/kpis?range=last24h · GET /api/report/top-resources?range=last7d · GET /api/report/cycle-time · Kafka topics: bookings.events, audit.timeline</p>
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

  data = this.dataService;

  readonly lineChartType: ChartType = 'line';
  readonly barChartType: ChartType = 'bar';
  readonly doughnutChartType: ChartType = 'doughnut';

  kpis = computed(() => {
    const k = this.dataService.reportKpis();
    return [
      { label: 'Reservas (24h)', value: `${k.totalReservas}`, icon: Activity, color: 'bg-green-50 text-[#5cb85c]' },
      { label: 'Tasa Aprobación (todas)', value: `${k.tasaAprobacion}%`, icon: TrendingUp, color: 'bg-blue-50 text-blue-600' },
      { label: 'Tiempo de Ciclo Prom. (7d)', value: `${k.tiempoCicloPromedio}h`, icon: Clock, color: 'bg-yellow-50 text-yellow-600' },
      { label: 'Tasa Cancelación (todas)', value: `${k.tasaCancelacion}%`, icon: Activity, color: 'bg-purple-50 text-purple-600' },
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
    const sorted = this.dataService.hourlyTotals();
    return {
      labels: sorted.map((d) => new Date(d.bucketHour).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })),
      datasets: [
        {
          label: 'Reservas',
          data: sorted.map((d) => d.bookingsCount),
          borderColor: '#5cb85c',
          backgroundColor: 'rgba(92,184,92,0.1)',
          borderWidth: 2,
          tension: 0.4,
          pointRadius: 3,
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
    const sorted = this.dataService.hourlyTotals();
    return {
      labels: sorted.map((d) => new Date(d.bucketHour).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })),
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
   * Exporta a PDF los KPIs y todos los gráficos de la página. Los gráficos de Chart.js se copian como imagen desde su
   * canvas (marcados con data-pdf-title); el ranking y la distribución se dibujan en el PDF. jsPDF se carga recién aquí.
   */
  async exportPdf(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const { jsPDF } = await import('jspdf');
      const canvases = Array.from(this.host.nativeElement.querySelectorAll<HTMLCanvasElement>('canvas[data-pdf-title]'));
      const doc = buildReportPdf(jsPDF, {
        generatedAt: new Date(),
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
      this.download(doc, `reporte-campuslab-${stamp}.pdf`);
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

