import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BookingsPageComponent, NewReservationModalComponent } from './bookings-page.component';
import { RouterTestingHarness } from '@angular/router/testing';
import { CatalogPageComponent } from './catalog-page.component';
import { CalendarPageComponent } from './calendar-page.component';
import { ScanPageComponent } from './scan-page.component';
import { ScanResultPageComponent } from './scan-result-page.component';
import { DashboardAlertsComponent } from '../components/dashboard-alerts.component';
import { QrModalComponent } from '../components/qr-modal.component';
import { DataService } from '../services/data.service';
import { ToastService } from '../services/toast.service';
import { provideAuthRoles } from '../../testing/auth-testing';
import { Booking, CatalogResource, Role } from '../models';
import { toIsoDate } from '../shared/report-range';

describe('calendario, escaneo, QR y alertas (pantallas)', () => {
  function setup(roles: Role[] = ['ADMIN']) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideAuthRoles(roles)],
    });
    return { data: TestBed.inject(DataService), http: TestBed.inject(HttpTestingController) };
  }
  const nextWeek = () => toIsoDate(new Date(Date.now() + 7 * 86_400_000));
  const resource = { id: 1, labId: 1, labName: 'Lab A', name: 'Microscopio', resourceType: 'EQUIPO', status: 'DISPONIBLE' } as CatalogResource;
  const booking = (extra: Partial<Booking> = {}) =>
    ({
      id: 7, resourceId: 1, resourceNombre: 'Microscopio', studentEmail: 'ana@duocuc.cl', purpose: 'Práctica',
      startTime: `${toIsoDate(new Date())}T00:00:00`, endTime: `${toIsoDate(new Date())}T23:59:59`, status: 'EN_PREPARACION', ...extra,
    }) as Booking;

  describe('calendario', () => {
    it('el técnico ve el nombre en el horario y, al pulsarlo, la ficha con nombre y correo', () => {
      const { data } = setup(['TECNICO']);
      const fixture = TestBed.createComponent(CalendarPageComponent);
      data.resources.set([resource]);
      fixture.componentInstance.goToWeek(new Date(2030, 2, 4));
      data.bookings.set([
        booking({ studentName: 'Ana Torres', status: 'APROBADA', startTime: '2030-03-05T10:00:00', endTime: '2030-03-05T11:00:00' }),
      ]);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const busy = root.querySelector<HTMLButtonElement>('button[data-slot=busy]')!;
      expect(busy.textContent?.trim()).toBe('Ana Torres');
      expect(busy.title).toContain('ana@duocuc.cl');

      busy.click();
      fixture.detectChanges();
      expect(root.querySelector('[data-detail=name]')!.textContent).toContain('Ana Torres');
      expect(root.querySelector('[data-detail=email]')!.getAttribute('href')).toBe('mailto:ana@duocuc.cl');
      expect(root.querySelector('[data-booking-detail]')!.textContent).toContain('05-03-2030 10:00–11:00');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(root.querySelector('[data-booking-detail]')).toBeNull();
    });

    it('un alumno ve "Reservado" sin el correo, y al elegir un hueco libre va a Nueva reserva', () => {
      const { data } = setup(['ESTUDIANTE']);
      const fixture = TestBed.createComponent(CalendarPageComponent);
      const comp = fixture.componentInstance;
      data.resources.set([resource]);
      comp.moveWeek(1);
      data.bookings.set([booking({ startTime: `${nextWeek()}T10:00:00`, endTime: `${nextWeek()}T11:00:00`, status: 'APROBADA' })]);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const busy = root.querySelector<HTMLElement>('[data-slot=busy]')!;
      expect(busy.textContent?.trim()).toBe('Reservado');
      expect(busy.title).not.toContain('ana@duocuc.cl');

      const navigate = spyOn(TestBed.inject(Router), 'navigate');
      root.querySelector<HTMLButtonElement>('[data-slot=free]')!.click();
      expect(navigate).toHaveBeenCalledWith(['/bookings'], {
        queryParams: jasmine.objectContaining({ new: 1, resourceId: 1, start: jasmine.stringMatching(/^\d\d:00$/) }),
      });
    });

    it('avisa si el recurso está en mantenimiento y filtra por laboratorio', () => {
      const { data } = setup();
      const fixture = TestBed.createComponent(CalendarPageComponent);
      data.resources.set([{ ...resource, status: 'MANTENIMIENTO' }, { ...resource, id: 2, labId: 2, name: 'Zeta' }]);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('en mantenimiento');

      fixture.componentInstance.onLab(2);
      expect(fixture.componentInstance.resourceId()).toBe(2);
      fixture.componentInstance.onLab(9);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('No hay recursos para mostrar');

      const comp = fixture.componentInstance;
      comp.onLab(0);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const trigger = root.querySelector<HTMLButtonElement>('[data-filter=resource]')!;
      const options = () => Array.from(root.querySelectorAll('[role=option]')).map((o) => o.textContent!.trim());
      const press = (key: string) => {
        root.querySelector('[data-filter=name]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        fixture.detectChanges();
      };

      trigger.click();
      fixture.detectChanges();
      expect(options()).toEqual(['Microscopio · Lab A', 'Zeta · Lab A']);
      comp.onTerm('nada');
      fixture.detectChanges();
      expect(root.textContent).toContain('Ningún recurso coincide con "nada"');
      expect(comp.selected()).not.toBeNull(); // buscar no cambia el calendario hasta elegir

      comp.onTerm('zet');
      fixture.detectChanges();
      expect(options()).toEqual(['Zeta · Lab A']);
      press('ArrowDown');
      press('Enter');
      expect([comp.resourceId(), comp.open()]).toEqual([2, false]);

      trigger.click();
      fixture.detectChanges();
      expect([comp.term(), comp.active()]).toEqual(['', 1]); // se abre limpio, en el recurso elegido
      press('ArrowUp');
      press('Escape');
      expect([comp.resourceId(), comp.open()]).toEqual([2, false]);

      trigger.click();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[role=option]')!.click();
      fixture.detectChanges();
      expect(comp.resourceId()).toBe(1);

      trigger.click();
      comp.onFocusOut({ currentTarget: trigger.parentElement, relatedTarget: document.body } as unknown as FocusEvent);
      expect(comp.open()).toBeFalse();

      // Calendario semanal: se abre en el mes de la semana vista y se elige la fila completa
      comp.goToWeek(new Date(2030, 2, 4));
      fixture.detectChanges();
      const openPicker = () => {
        root.querySelector<HTMLButtonElement>('[data-week-picker]')!.click();
        fixture.detectChanges();
      };
      const month = () => root.querySelector('[data-month]')?.textContent?.trim();

      openPicker();
      expect(month()).toBe('Marzo 2030');
      expect(root.querySelector('[aria-pressed=true][data-monday]')!.getAttribute('data-monday')).toBe('2030-03-04');
      root.querySelector<HTMLButtonElement>('[aria-label="Mes siguiente"]')!.click();
      fixture.detectChanges();
      expect(month()).toBe('Abril 2030');
      root.querySelector<HTMLButtonElement>('[data-monday="2030-04-15"]')!.click();
      fixture.detectChanges();
      expect(comp.weekLabel()).toBe('15-04-2030 al 21-04-2030');
      expect(month()).toBeUndefined(); // se cierra al elegir

      openPicker();
      root.querySelector<HTMLButtonElement>('[aria-label="Mes anterior"]')!.click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(month()).toBeUndefined();

      openPicker();
      document.body.click();
      fixture.detectChanges();
      expect(month()).toBeUndefined();

      openPicker();
      root.querySelector<HTMLButtonElement>('[data-current-week]')!.click();
      fixture.detectChanges();
      expect(comp.week().some((d) => d.isToday)).toBeTrue();
    });
  });

  describe('escanear', () => {
    it('un número escrito abre la reserva; uno inválido muestra el error', () => {
      setup();
      const fixture = TestBed.createComponent(ScanPageComponent);
      const comp = fixture.componentInstance;
      const navigate = spyOn(TestBed.inject(Router), 'navigate');
      comp.manual = 'abc';
      comp.openManual();
      expect(comp.manualError()).toContain('número de reserva válido');
      comp.manual = '#12';
      comp.openManual();
      expect(navigate).toHaveBeenCalledWith(['/scan', 12]);
    });

    it('un QR ajeno no navega; uno de reserva detiene la cámara y abre la reserva', async () => {
      setup();
      const fixture = TestBed.createComponent(ScanPageComponent);
      fixture.detectChanges();
      const comp = fixture.componentInstance;
      const stop = jasmine.createSpy('stop');
      let read!: (text: string) => void;
      spyOn(comp, 'openScanner').and.callFake(async (_video, onText) => {
        read = onText;
        return { stop };
      });
      const navigate = spyOn(TestBed.inject(Router), 'navigate');

      await comp.startCamera();
      expect(comp.scanning()).toBeTrue();
      read('https://sitio-ajeno.com/login');
      expect(navigate).not.toHaveBeenCalled();
      expect(comp.cameraError()).toContain('no es de una reserva');
      read('http://localhost:4200/scan/33');
      expect(stop).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/scan', 33]);
    });

    it('explica por qué no se pudo abrir la cámara y la apaga al salir', async () => {
      setup();
      spyOn(console, 'error');
      const fixture = TestBed.createComponent(ScanPageComponent);
      fixture.detectChanges();
      const comp = fixture.componentInstance;
      const open = spyOn(comp, 'openScanner').and.rejectWith(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
      await comp.startCamera();
      expect(comp.cameraError()).toContain('permiso');
      open.and.rejectWith(new Error('sin cámara'));
      await comp.startCamera();
      expect(comp.cameraError()).toContain('HTTPS');

      const stop = jasmine.createSpy('stop');
      open.and.resolveTo({ stop });
      await comp.startCamera();
      fixture.destroy();
      expect(stop).toHaveBeenCalled();
    });
  });

  describe('resultado del escaneo', () => {
    function open(id: string) {
      const ctx = setup(['TECNICO']);
      const fixture = TestBed.createComponent(ScanResultPageComponent);
      fixture.componentRef.setInput('id', id);
      fixture.detectChanges();
      return { ...ctx, fixture, root: fixture.nativeElement as HTMLElement };
    }
    const isBooking = (r: { url: string; method: string }) => r.method === 'GET' && r.url.endsWith('/bookings/7');

    it('muestra la reserva y "Entregar" la pasa a En uso', () => {
      const { http, fixture, root } = open('7');
      http.expectOne(isBooking).flush(booking());
      fixture.detectChanges();
      const button = root.querySelector<HTMLButtonElement>('[data-action]')!;
      expect(button.textContent?.trim()).toBe('Entregar');

      button.click();
      const put = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/bookings/7/status'));
      expect(put.request.body).toEqual({ status: 'EN_USO' });
      put.flush(booking({ status: 'EN_USO' }));
      fixture.detectChanges();
      expect(root.querySelector('[data-status]')!.textContent?.trim()).toBe('En uso');
      expect(TestBed.inject(ToastService).toasts()[0].message).toContain('En uso');
    });

    it('una reserva solicitada se puede aprobar o cancelar, confirmando la cancelación', () => {
      const { http, fixture, root } = open('7');
      http.expectOne(isBooking).flush(booking({ status: 'SOLICITADA', startTime: '2030-01-10T10:00:00', endTime: '2030-01-10T11:00:00' }));
      fixture.detectChanges();
      expect(root.querySelector('[data-action]')!.textContent?.trim()).toBe('Aprobar');

      root.querySelector<HTMLButtonElement>('[data-cancel]')!.click();
      fixture.detectChanges();
      http.expectNone((r) => r.method === 'PUT'); // primero pide confirmar

      root.querySelector<HTMLButtonElement>('[data-confirm-cancel]')!.click();
      const put = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/bookings/7/status'));
      expect(put.request.body).toEqual({ status: 'CANCELADA' });
      put.flush(booking({ status: 'CANCELADA' }));
      fixture.detectChanges();
      expect(root.querySelector('[data-action]')).toBeNull();
      expect(root.querySelector('[data-cancel]')).toBeNull();
    });

    it('si el cambio falla avisa y vuelve a leer la reserva', () => {
      const { http, fixture } = open('7');
      http.expectOne(isBooking).flush(booking());
      fixture.componentInstance.advance('EN_USO');
      http.expectOne((r) => r.method === 'PUT').flush({ message: 'Transición inválida' }, { status: 409, statusText: 'Conflict' });
      expect(TestBed.inject(ToastService).toasts()[0].message).toContain('Transición inválida');
      http.expectOne(isBooking).flush(booking({ status: 'CANCELADA' }));
      expect(fixture.componentInstance.action()!.next).toBeNull();
    });

    it('reserva inexistente o número inválido', () => {
      const { http, fixture, root } = open('7');
      http.expectOne(isBooking).flush(null, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      expect(root.textContent).toContain('No existe una reserva con ese número');

      fixture.componentRef.setInput('id', 'abc');
      fixture.detectChanges();
      expect(root.textContent).toContain('no es válido');
    });
  });

  it('las alertas solo las ven técnico y admin', () => {
    const { data } = setup(['ESTUDIANTE']);
    const fixture = TestBed.createComponent(DashboardAlertsComponent);
    data.bookings.set([booking({ status: 'EN_USO', endTime: '2026-01-01T10:00:00' })]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('las alertas listan atrasos y stock, o dicen que no hay nada', () => {
    const { data } = setup(['TECNICO']);
    const fixture = TestBed.createComponent(DashboardAlertsComponent);
    data.bookings.set([]);
    data.resources.set([]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Sin alertas');

    data.bookings.set(Array.from({ length: 7 }, (_, i) => booking({ id: i + 1, status: 'EN_USO', endTime: '2026-01-01T10:00:00' })));
    data.resources.set([
      { ...resource, id: 3, name: 'Agar', resourceType: 'INSUMO', quantityAvailable: 1, reorderThreshold: 4 } as CatalogResource,
    ]);
    fixture.detectChanges();
    expect(root.textContent).toContain('Devoluciones atrasadas (7)');
    const more = root.querySelector<HTMLButtonElement>('[data-more=overdue]')!;
    expect(more.textContent?.trim()).toBe('Ver los 2 más');
    expect(root.querySelectorAll('[data-alerts=overdue] li').length).toBe(5);
    more.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-alerts=overdue] li').length).toBe(7);
    expect(more.textContent?.trim()).toBe('Ver menos');
    const link = root.querySelector('[data-alerts=stock] a')!.getAttribute('href')!;
    expect(decodeURIComponent(link)).toBe('/catalog?tab=supplies&q=Agar · Lab A');
    expect(root.textContent).toContain('quedan 1 (mínimo 4)');
  });

  it('el modal de QR genera la imagen', async () => {
    setup();
    const fixture = TestBed.createComponent(QrModalComponent);
    fixture.componentRef.setInput('booking', booking());
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    expect(fixture.componentInstance.image()).toMatch(/^data:image\/png;base64,/);
    expect((fixture.nativeElement as HTMLElement).querySelector('img')!.alt).toContain('reserva 7');
  });
});

describe('Reservas: llegada desde el calendario y QR', () => {
  it('abre Nueva reserva ya completada y muestra "Ver QR" solo si la reserva lo admite', () => {
    const query = convertToParamMap({ new: '1', resourceId: '4', date: '2099-05-20', start: '09:00' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideAuthRoles(['ADMIN']),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: query } } },
      ],
    });
    const data = TestBed.inject(DataService);
    data.resources.set([{ id: 4, labId: 1, labName: 'Lab A', name: 'Osciloscopio', resourceType: 'EQUIPO', status: 'DISPONIBLE' } as CatalogResource]);
    const fixture = TestBed.createComponent(BookingsPageComponent);
    fixture.detectChanges();
    TestBed.tick();

    const modal = fixture.debugElement.query((d) => d.componentInstance instanceof NewReservationModalComponent)
      .componentInstance as NewReservationModalComponent;
    expect(modal.selectedResource()?.id).toBe(4);
    expect([modal.date, modal.startHour, modal.endHour]).toEqual(['2099-05-20', '09:00', '10:00']);

    const page = fixture.componentInstance;
    page.closeModal();
    const approved = { id: 9, resourceId: 4, status: 'APROBADA', startTime: '2099-05-20T09:00:00', endTime: '2099-05-20T10:00:00' } as Booking;
    data.bookings.set([approved]);
    page.selected.set(approved);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('[data-show-qr]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-qr-modal')).not.toBeNull();

    page.qrBooking.set(null);
    page.selected.set({ ...approved, status: 'SOLICITADA' });
    fixture.detectChanges();
    expect(root.querySelector('[data-show-qr]')).toBeNull();
  });
});

describe('Catálogo: llegada desde las alertas', () => {
  it('abre la pestaña Insumos y deja solo el insumo del laboratorio indicado', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'catalog', component: CatalogPageComponent }]),
        provideAuthRoles(['ADMIN']),
      ],
    });
    const supply = (id: number, labName: string) =>
      ({ id, labId: id, labName, name: 'Protoboard 830 puntos', resourceType: 'INSUMO', status: 'DISPONIBLE' }) as CatalogResource;
    return RouterTestingHarness.create('/catalog?tab=supplies&q=Protoboard 830 puntos · Lab B').then(async (harness) => {
      const page = harness.routeDebugElement!.componentInstance as CatalogPageComponent;
      TestBed.inject(DataService).resources.set([supply(1, 'Lab A'), supply(2, 'Lab B')]);
      expect(page.tab()).toBe('supplies');
      expect(page.filteredSupplies().map((s) => s.id)).toEqual([2]);

      await harness.navigateByUrl('/catalog?tab=equipment&q=osc');
      expect([page.tab(), page.search()]).toEqual(['equipment', 'osc']);
    });
  });
});
