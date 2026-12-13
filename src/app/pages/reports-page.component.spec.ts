//PARA TESTING
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { ReportsPageComponent } from './reports-page.component';
import { DataService } from '../services/data.service';
import { Booking, BookingStatus, CatalogResource } from '../models';
import { provideAuthRoles } from '../../testing/auth-testing';
import { ToastService } from '../services/toast.service';
import { jsPDF } from 'jspdf';
import { HttpTestingController } from '@angular/common/http/testing';

// Todas creadas dentro del rango de las pruebas (noviembre 2026)
const booking = (id: number, status: BookingStatus) => ({ id, status, createdAt: '2026-11-23T10:00:00' }) as Booking;
const NOVIEMBRE = { preset: 'custom' as const, from: '2026-11-01', to: '2026-11-30' };
const DIA = { preset: 'custom' as const, from: '2026-11-23', to: '2026-11-23' };

describe('ReportsPageComponent', () => {
  let fixture: ComponentFixture<ReportsPageComponent>;
  let data: DataService;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReportsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideAuthRoles(), provideCharts(withDefaultRegisterables())],
    });
    data = TestBed.inject(DataService);
    data.reportRange.set(NOVIEMBRE);
    fixture = TestBed.createComponent(ReportsPageComponent);
    fixture.detectChanges();
  });

  const kpi = (label: string) =>
    Array.from(root().querySelectorAll('p')).find((p) => p.textContent?.trim() === label)?.previousElementSibling?.textContent?.trim();

  it('muestra las 4 tarjetas KPI con los valores calculados', () => {
    data.hourlyMetrics.set([
      { labId: 1, bucketHour: '2026-11-23T10:00:00', bookingsCount: 4, avgCycleMinutes: 120 },
      { labId: 1, bucketHour: '2026-11-23T11:00:00', bookingsCount: 1, avgCycleMinutes: 60 },
    ]);
    data.cycleTime.set({ days: 7, returned: 2, cancelled: 0, inProgress: 0, avgCycleMinutes: 90, maxCycleMinutes: 120 });
    data.bookings.set([booking(1, 'APROBADA'), booking(2, 'DEVUELTA'), booking(3, 'CANCELADA'), booking(4, 'SOLICITADA')]);
    fixture.detectChanges();

    expect(kpi('Reservas Solicitadas')).toBe('5');
    expect(kpi('Tasa Aprobación')).toBe('50%');
    expect(kpi('Tiempo de Ciclo Prom.')).toBe('1.5h');
    expect(kpi('Tasa Cancelación')).toBe('25%');
  });

  it('sin datos muestra los estados vacíos en vez de gráficos', () => {
    expect(text()).toContain('Sin datos en el período');
    expect(text()).toContain('Sin reservas creadas en el período');
    expect(root().querySelectorAll('canvas').length).toBe(0);
  });

  it('con un rango de un día dibuja los gráficos por hora', () => {
    data.reportRange.set(DIA);
    data.hourlyMetrics.set([
      { labId: 1, bucketHour: '2026-11-23T11:00:00', bookingsCount: 2, avgCycleMinutes: null },
      { labId: 1, bucketHour: '2026-11-23T09:00:00', bookingsCount: 5, avgCycleMinutes: 45 },
    ]);
    fixture.detectChanges();

    const c = fixture.componentInstance;
    const reservas = c.reservasChartData();
    expect(reservas.labels?.length).toBe(24);
    expect(reservas.datasets[0].data.slice(9, 12)).toEqual([5, 0, 2]);
    expect(c.cicloChartData().datasets[0].data.slice(9, 12)).toEqual([45, 0, 0]);
    expect(text()).toContain('Reservas por Hora');
    expect(root().querySelectorAll('canvas').length).toBe(2);
  });

  it('lista los recursos más usados con su nombre del catálogo y el más usado primero', () => {
    data.resources.set([{ id: 101, name: 'Impresora 3D' } as CatalogResource]);
    data.resourceUsage.set([
      { resourceId: 101, periodStart: '', periodEnd: '', usageCount: 2, totalDurationMinutes: null },
      { resourceId: 7, periodStart: '', periodEnd: '', usageCount: 8, totalDurationMinutes: null },
    ]);
    fixture.detectChanges();

    const t = text();
    expect(t).toContain('Recurso #7');
    expect(t).toContain('8 usos');
    expect(t.indexOf('Recurso #7')).toBeLessThan(t.indexOf('Impresora 3D'));
    expect(fixture.componentInstance.maxTopUsos()).toBe(8);
  });

  it('la distribución de estados usa etiquetas legibles y el conteo por estado', () => {
    data.bookings.set([booking(1, 'EN_PREPARACION'), booking(2, 'EN_PREPARACION'), booking(3, 'CANCELADA')]);
    fixture.detectChanges();

    expect(text()).toContain('En Preparación');
    expect(text()).toContain('Cancelada');
    const chart = fixture.componentInstance.estadosChartData();
    expect(chart.labels).toEqual(['En Preparación', 'Cancelada']);
    expect(chart.datasets[0].data).toEqual([2, 1]);
  });

  describe('filtro por rango de fechas', () => {
    const chip = (label: string) =>
      Array.from(root().querySelectorAll<HTMLButtonElement>('[data-range-filter] button')).find((b) => b.textContent?.trim() === label)!;
    const reportRequests = (http: HttpTestingController) =>
      http.match((r) => /report\/(kpis|top-resources|cycle-time)$/.test(r.url));

    it('los atajos cambian el rango y vuelven a pedir las métricas', () => {
      const http = TestBed.inject(HttpTestingController);
      http.match(() => true);
      chip('Últimos 30 días').click();
      fixture.detectChanges();

      expect(data.reportRange().preset).toBe('30d');
      const reqs = reportRequests(http);
      expect(reqs.length).toBe(3);
      expect(reqs.every((r) => r.request.params.get('from') === data.reportRange().from)).toBeTrue();
      expect(chip('Últimos 30 días').getAttribute('aria-pressed')).toBe('true');
      expect(root().querySelector('[data-range-detail]')?.textContent).toContain('Últimos 30 días');
    });

    it('con un rango de más de dos días los gráficos van por día', () => {
      data.reportRange.set({ preset: 'custom', from: '2026-11-20', to: '2026-11-26' });
      data.hourlyMetrics.set([
        { labId: 1, bucketHour: '2026-11-21T09:00:00', bookingsCount: 2, avgCycleMinutes: null },
        { labId: 2, bucketHour: '2026-11-21T15:00:00', bookingsCount: 1, avgCycleMinutes: null },
      ]);
      fixture.detectChanges();

      expect(text()).toContain('Reservas por Día');
      expect(fixture.componentInstance.reservasChartData().labels).toEqual(['20-11', '21-11', '22-11', '23-11', '24-11', '25-11', '26-11']);
      expect(fixture.componentInstance.reservasChartData().datasets[0].data).toEqual([0, 3, 0, 0, 0, 0, 0]);
      expect(root().querySelector('canvas')?.getAttribute('data-pdf-title')).toBe('Reservas por día');
    });

    it('el rango personalizado valida las fechas y marca los campos en rojo', () => {
      chip('Personalizado').click();
      fixture.detectChanges();
      const c = fixture.componentInstance;
      c.customFrom.set('2026-11-20');
      c.customTo.set('2026-11-10');
      (root().querySelector('[data-range-filter] form button[type=submit]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(text()).toContain('La fecha "desde" no puede ser posterior a "hasta".');
      expect(root().querySelector('input[name=from]')?.className).toContain('border-red-400');
      expect(data.reportRange()).toEqual(NOVIEMBRE);
    });

    it('el rango personalizado válido se aplica y cierra el formulario', () => {
      chip('Personalizado').click();
      fixture.detectChanges();
      const c = fixture.componentInstance;
      expect(c.customFrom()).toBe('2026-11-01'); // parte del rango vigente
      c.customFrom.set('2026-11-10');
      c.customTo.set('2026-11-20');
      (root().querySelector('[data-range-filter] form button[type=submit]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(data.reportRange()).toEqual({ preset: 'custom', from: '2026-11-10', to: '2026-11-20' });
      expect(root().querySelector('[data-range-filter] form')).toBeNull();
      expect(root().querySelector('[data-range-detail]')?.textContent).toContain('10-11-2026 al 20-11-2026');
    });

    it('la distribución de estados ignora las reservas creadas fuera del rango', () => {
      data.bookings.set([booking(1, 'APROBADA'), { ...booking(2, 'CANCELADA'), createdAt: '2026-10-15T10:00:00' }]);
      fixture.detectChanges();
      expect(fixture.componentInstance.estadosChartData().datasets[0].data).toEqual([1]);
    });
  });

  describe('exportar a PDF', () => {
    it('descarga un PDF con los gráficos de la página y avisa con un toast', async () => {
      const save = spyOn(fixture.componentInstance, 'download');
      const addImage = spyOn(jsPDF.API as unknown as { addImage: () => unknown }, 'addImage').and.callThrough();
      data.hourlyMetrics.set([{ labId: 1, bucketHour: '2026-11-23T09:00:00', bookingsCount: 5, avgCycleMinutes: 45 }]);
      data.bookings.set([booking(1, 'APROBADA'), booking(2, 'CANCELADA')]);
      fixture.detectChanges();

      const button = Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.includes('Exportar PDF'))!;
      const run = spyOn(fixture.componentInstance, 'exportPdf').and.callThrough();
      button.click();
      expect(fixture.componentInstance.exporting()).toBeTrue();
      await run.calls.mostRecent().returnValue; // jsPDF se carga bajo demanda

      expect(save).toHaveBeenCalledOnceWith(
        jasmine.any(Object),
        jasmine.stringMatching(/^reporte-campuslab-2026-11-01-a-2026-11-30-\d{12}\.pdf$/)
      );
      // 2 canvas: reservas y tiempo de ciclo (la dona de estados se dibuja en el PDF con su leyenda)
      expect(addImage).toHaveBeenCalledTimes(2);
      expect(TestBed.inject(ToastService).toasts().map((t) => t.message)).toEqual(['Reporte PDF generado.']);
      expect(fixture.componentInstance.exporting()).toBeFalse();
    });

    it('si falla muestra un toast de error y reactiva el botón', async () => {
      spyOn(console, 'error');
      spyOn(fixture.componentInstance, 'download').and.throwError('disco lleno');
      await fixture.componentInstance.exportPdf();
      expect(TestBed.inject(ToastService).toasts()[0]).toEqual(
        jasmine.objectContaining({ type: 'error', message: 'No se pudo generar el PDF.' })
      );
      expect(fixture.componentInstance.exporting()).toBeFalse();
    });
  });

  it('statusLabel devuelve el código tal cual si no lo conoce', () => {
    expect(fixture.componentInstance.statusLabel('DESCONOCIDO')).toBe('DESCONOCIDO');
  });
});
