import { Component, DestroyRef, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { DataService } from '../services/data.service';
import { SCREEN_ROLES } from '../services/permissions';
import { AuthService } from '../services/auth.service';
import { buildTodayOccupancy } from '../shared/today-occupancy';
import {
  LucideAngularModule,
  TrendingUp,
  AlertCircle,
  MoreHorizontal,
  RefreshCw,
  Plus,
} from 'lucide-angular';
import { BaseChartDirective } from 'ng2-charts';
import {
  ChartConfiguration,
  ChartOptions,
  ChartType,
  TooltipItem,
} from 'chart.js';

import { DashboardAlertsComponent } from '../components/dashboard-alerts.component';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    DashboardAlertsComponent, CommonModule,
    BaseChartDirective,
    LucideAngularModule,
  ],
  template: `
    <div class="p-4 sm:p-8 space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Dashboard</h1>
          <p class="text-sm text-gray-500 mt-0.5">Panel de operaciones · actualizado hace 30 seg</p>
        </div>
        @if (canBook()) {
          <button
            (click)="goNewReservation()"
            class="flex items-center gap-2 bg-[#5cb85c] hover:bg-[#449d44] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors shadow-sm"
          >
            <lucide-icon [img]="Plus" size="16" />
            Nueva Reserva
          </button>
        }
      </div>

      <app-dashboard-alerts />

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div class="flex items-start justify-between mb-3">
            <div>
              <p class="text-xs font-semibold text-gray-500 uppercase tracking-wider">Reservas Activas</p>
              <p class="text-3xl font-bold text-gray-900 mt-1">{{ data.activeBookingsCount() }}</p>
            </div>
            <div class="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center">
              <lucide-icon [img]="TrendingUp" size="18" class="text-[#5cb85c]" />
            </div>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-semibold text-[#5cb85c] bg-green-50 px-2 py-0.5 rounded-full">+5%</span>
            <span class="text-xs text-gray-400">vs. semana anterior</span>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div class="flex items-start justify-between mb-2">
            <div>
              <p class="text-xs font-semibold text-gray-500 uppercase tracking-wider">Ocupación de Equipos</p>
              <p class="text-3xl font-bold text-gray-900 mt-1">{{ data.equipmentOccupancy().pct }}%</p>
              <p class="text-xs text-gray-400 mt-1">{{ data.equipmentOccupancy().inUse }} en uso</p>
            </div>
            <div class="relative w-[90px] h-[90px]">
              <svg width="90" height="90" class="-rotate-90">
                <circle cx="45" cy="45" r="36" fill="none" stroke="#e5e7eb" stroke-width="8" />
                <circle
                  cx="45" cy="45" r="36" fill="none" stroke="#5cb85c" stroke-width="8"
                  [attr.stroke-dasharray]="circleCirc"
                  [attr.stroke-dashoffset]="circleOffset()"
                  stroke-linecap="round"
                />
              </svg>
              <span class="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#5cb85c]">{{ data.equipmentOccupancy().pct }}%</span>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div class="flex items-start justify-between mb-3">
            <div>
              <p class="text-xs font-semibold text-gray-500 uppercase tracking-wider">Aprobaciones Pendientes</p>
              <p class="text-3xl font-bold text-gray-900 mt-1">{{ data.pendingApprovalsCount() }}</p>
            </div>
            <div class="w-9 h-9 rounded-lg bg-yellow-50 flex items-center justify-center">
              <lucide-icon [img]="AlertCircle" size="18" class="text-yellow-500" />
            </div>
          </div>
          <p class="text-xs text-gray-400">Reservas en estado SOLICITADA</p>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-semibold text-gray-900 text-sm">Reservas: Estado y Flujo</h3>
              <p class="text-xs text-gray-400 mt-0.5">Estados actuales en transición</p>
            </div>
            <button class="text-gray-400 hover:text-gray-600">
              <lucide-icon [img]="MoreHorizontal" size="16" />
            </button>
          </div>

          <div class="flex items-start gap-0 overflow-x-auto pb-2">
            @for (step of data.workflowSteps(); track step.id; let i = $index) {
              <div class="flex items-center">
                <div class="flex flex-col items-center min-w-[110px]">
                  <div
                    class="w-10 h-10 rounded-full border-2 flex items-center justify-center mb-2 transition-all"
                    [class]="stepCss(step)"
                  >
                    @if (step.done) {
                      <svg width="14" height="14" viewBox="0 0 14 14">
                        <path d="M11.5 3.5L5.5 9.5L2.5 6.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
                      </svg>
                    } @else {
                      <div class="w-2 h-2 rounded-full" [class]="step.active ? 'bg-white' : 'bg-gray-300'"></div>
                    }
                  </div>
                  <span class="text-[10px] font-bold text-center leading-tight px-1"
                        [class]="stepLabelCss(step)">{{ step.label }}</span>
                  <p class="text-[9px] text-gray-400 text-center mt-1 px-1 leading-tight line-clamp-2">{{ step.desc }}</p>
                </div>
                @if (i < data.workflowSteps().length - 1) {
                  <div class="h-0.5 w-6 mb-8 shrink-0" [class]="step.done ? 'bg-[#5cb85c]' : 'bg-gray-200'"></div>
                }
              </div>
            }
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-semibold text-gray-900 text-sm">{{ canSeeAllBookings() ? 'Ocupación de Hoy por Hora' : 'Mis Reservas de Hoy por Hora' }}</h3>
              <p class="text-xs text-gray-400 mt-0.5">
                Reservas que ocupan cada hora, según su estado actual. Las canceladas no se cuentan.
              </p>
            </div>
            <span class="text-xs font-semibold text-gray-500 bg-gray-50 px-2 py-1 rounded shrink-0">
              {{ occupancy().total }} reserva(s) hoy
            </span>
          </div>
          @if (occupancy().total === 0) {
            <div class="h-[180px] flex items-center justify-center text-xs text-gray-400">No hay reservas para hoy</div>
          } @else {
            <div style="height: 180px;">
              <canvas baseChart
                      [data]="occupancyChartData()"
                      [options]="occupancyChartOptions"
                      [type]="barChartType">
              </canvas>
            </div>
          }
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
        <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h3 class="font-semibold text-gray-900 text-sm">Estado de Equipos — Tiempo Real</h3>
            <p class="text-xs text-gray-400 mt-0.5">Distribución de ocupación por tipo de equipo</p>
          </div>
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-4 text-xs text-gray-500">
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-[#5cb85c] inline-block"></span>Ocupado</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-[#a8d5a8] inline-block"></span>Disponible</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-[#fbbf24] inline-block"></span>Mantenimiento</span>
            </div>
            <button (click)="refresh()" class="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded" title="Actualizar datos">
              <lucide-icon [img]="RefreshCw" size="14" />
            </button>
          </div>
        </div>
        <div style="height: 160px;">
          <canvas baseChart
                  [data]="equipmentChartData()"
                  [options]="equipmentChartOptions"
                  [type]="barChartType">
          </canvas>
        </div>
      </div>

      @if (canSeeDlq()) {
        <div class="bg-white rounded-xl border p-6 shadow-sm" data-dlq
             [class]="data.dlqStatus()?.status === 'ALERT' ? 'border-red-300' : 'border-gray-200'">
          <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
            <h3 class="font-semibold text-gray-900 text-sm">Mensajería · Mensajes Fallidos</h3>
            @switch (data.dlqStatus()?.status) {
              @case ('OK') {
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-green-100 text-green-700">Sin errores</span>
              }
              @case ('ALERT') {
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-700">
                  Alerta: {{ data.dlqStatus()!.totalInDlq }} en colas de error
                </span>
              }
              @default {
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">Sin datos</span>
              }
            }
          </div>

          @if (data.dlqStatus()?.queues?.length) {
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              @for (q of data.dlqStatus()!.queues; track q.queue) {
                <div class="rounded-lg border p-3" [class]="q.failed > 0 ? 'border-red-200 bg-red-50' : 'border-gray-100 bg-gray-50'">
                  <p class="text-xs font-semibold text-gray-700">{{ q.label }}</p>
                  <p class="text-2xl font-bold" [class]="q.failed > 0 ? 'text-red-600' : 'text-gray-900'">{{ q.failed }}</p>
                  <p class="text-[10px] text-gray-400">fallidos · {{ q.pending }} pendientes</p>
                </div>
              }
            </div>
          } @else {
            <p class="text-xs text-gray-400">No se pudo consultar el estado de las colas.</p>
          }
        </div>
      }

      <div class="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <h3 class="font-semibold text-gray-900 text-sm mb-4">Estado de los servicios</h3>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            @for (svc of microservices; track svc.name) {
              <div class="border border-gray-100 rounded-lg p-3 bg-gray-50">
                <div class="flex items-center gap-1.5 mb-1">
                  <div class="w-2 h-2 rounded-full animate-pulse"
                       [class]="svc.status === 'up' ? 'bg-[#5cb85c]' : 'bg-yellow-400'"></div>
                  <span class="text-xs font-semibold text-gray-700">{{ svc.name }}</span>
                </div>
                <p class="text-[10px] text-gray-400 leading-tight">{{ svc.port }}</p>
              </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class DashboardPageComponent {
  private dataService = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly TrendingUp = TrendingUp;
  readonly AlertCircle = AlertCircle;
  readonly MoreHorizontal = MoreHorizontal;
  readonly RefreshCw = RefreshCw;
  readonly Plus = Plus;

  data = this.dataService;

  readonly canSeeDlq = computed(() => this.auth.hasAnyRole('ADMIN', 'TECNICO'));
  readonly canSeeAllBookings = computed(() => this.auth.hasAnyRole('ADMIN', 'TECNICO'));
  readonly canBook = computed(() => this.auth.hasAnyRole(...SCREEN_ROLES.bookings));

  readonly circleCirc = 2 * Math.PI * 36;
  readonly circleOffset = computed(
    () => this.circleCirc - (this.data.equipmentOccupancy().pct / 100) * this.circleCirc
  );

  readonly barChartType: ChartType = 'bar';

  /** Hora actual, refrescada cada minuto: la hora marcada como "ahora" avanza sola. */
  readonly now = signal(new Date());

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 60_000);
    // Las colas de error se vuelven a consultar solas para que la alerta aparezca sin recargar la página
    const dlqTimer = this.canSeeDlq() ? setInterval(() => this.data.loadDlqStatus(), 30_000) : undefined;
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      clearInterval(dlqTimer);
    });
  }

  /** Se recalcula con la lista de reservas: cambiar el estado de una reserva actualiza el gráfico al instante. */
  readonly occupancy = computed(() =>
    buildTodayOccupancy(this.data.bookings(), this.data.resources(), this.now())
  );

  occupancyChartData = computed<ChartConfiguration['data']>(() => {
    const o = this.occupancy();
    return {
      labels: o.labels.map((l, i) => (i === o.currentIndex ? `${l} · ahora` : l)),
      datasets: o.series.map((s) => ({
        label: s.label,
        data: s.data,
        backgroundColor: s.color,
        borderWidth: 0,
        borderRadius: 3,
        stack: 'ocupacion',
      })),
    };
  });

  occupancyChartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { font: { size: 10 }, boxWidth: 10, boxHeight: 10 } },
      tooltip: {
        mode: 'index',
        bodyFont: { size: 11 },
        filter: (item) => (item.raw as number) > 0,
        callbacks: {
          title: (items) => {
            const h = this.occupancy().hours[items[0]?.dataIndex ?? 0];
            return `${String(h).padStart(2, '0')}:00 – ${String(h + 1).padStart(2, '0')}:00`;
          },
          label: (c) => ` ${c.dataset.label}: ${c.raw}`,
          footer: (items: TooltipItem<ChartType>[]) => {
            const labs = this.occupancy().labsByHour[items[0]?.dataIndex] ?? [];
            if (!labs.length) return '';
            const shown = labs.slice(0, 4).map(([name, n]) => `• ${name} (${n})`);
            if (labs.length > 4) shown.push(`• y ${labs.length - 4} más`);
            return ['Laboratorios ocupados:', ...shown];
          },
        },
      },
    },
    scales: {
      x: { stacked: true, ticks: { font: { size: 10 }, color: '#9ca3af' }, grid: { display: false } },
      y: {
        stacked: true,
        beginAtZero: true,
        title: { display: true, text: 'Reservas', font: { size: 10 }, color: '#9ca3af' },
        ticks: { font: { size: 10 }, color: '#9ca3af', precision: 0 },
        grid: { color: '#f0f0f0' },
      },
    },
  };

  /**
   * El BFF entrega CANTIDADES de equipos por categoría. Cada barra muestra el % dentro de su categoría (todas llegan
   * a 100 %, así se comparan categorías de distinto tamaño) y el tooltip muestra la cantidad real.
   */
  readonly equipmentPct = computed(() =>
    this.data.equipmentStatus().map((d) => {
      const total = d.ocupado + d.disponible + d.mantenimiento;
      const pct = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
      return { ...d, total, pOcupado: pct(d.ocupado), pDisponible: pct(d.disponible), pMantenimiento: pct(d.mantenimiento) };
    })
  );

  equipmentChartData = computed<ChartConfiguration['data']>(() => ({
    labels: this.equipmentPct().map((d) => d.name),
    datasets: [
      {
        label: 'Ocupado',
        data: this.equipmentPct().map((d) => d.pOcupado),
        backgroundColor: '#5cb85c',
        borderWidth: 0,
        stack: 'a',
      },
      {
        label: 'Disponible',
        data: this.equipmentPct().map((d) => d.pDisponible),
        backgroundColor: '#a8d5a8',
        borderWidth: 0,
        stack: 'a',
      },
      {
        label: 'Mantenimiento',
        data: this.equipmentPct().map((d) => d.pMantenimiento),
        backgroundColor: '#fbbf24',
        borderWidth: 0,
        stack: 'a',
      },
    ],
  }));

  equipmentChartOptions: ChartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        bodyFont: { size: 11 },
        callbacks: {
          label: (c) => {
            const d = this.equipmentPct()[c.dataIndex];
            const count = [d.ocupado, d.disponible, d.mantenimiento][c.datasetIndex];
            return `${c.dataset.label}: ${count} de ${d.total} equipo(s) (${c.raw}%)`;
          },
        },
      },
    },
    scales: {
      x: {
        stacked: true,
        max: 100,
        ticks: { font: { size: 10 }, color: '#9ca3af', callback: (v) => `${v}%` },
        grid: { display: false },
      },
      y: {
        stacked: true,
        ticks: { font: { size: 11 }, color: '#6b7280' },
        grid: { color: '#f0f0f0' },
      },
    },
  };

  microservices = [
    { name: 'Reservas', port: 'Operativo', status: 'up' },
    { name: 'Catálogo', port: 'Operativo', status: 'up' },
    { name: 'Notificaciones', port: 'Operativo', status: 'up' },
    { name: 'Auditoría', port: 'Operativo', status: 'up' },
    { name: 'Reportería', port: 'Con observaciones', status: 'warning' },
  ];

  stepCss(step: { active: boolean; done: boolean }): string {
    if (step.active) {
      return 'border-[#5cb85c] bg-[#5cb85c] text-white shadow-lg shadow-green-200';
    }
    if (step.done) {
      return 'border-[#5cb85c] bg-green-50 text-[#5cb85c]';
    }
    return 'border-gray-200 bg-white text-gray-300';
  }

  stepLabelCss(step: { active: boolean; done: boolean }): string {
    if (step.active) return 'text-[#5cb85c]';
    if (step.done) return 'text-gray-600';
    return 'text-gray-400';
  }

  refresh(): void {
    this.dataService.reloadAll();
  }

  goNewReservation(): void {
    this.router.navigate(['/bookings']);
  }
}

