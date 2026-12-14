//PARA TESTING
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { BookingsPageComponent, NewReservationModalComponent } from './bookings-page.component';
import { DataService } from '../services/data.service';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { CircleCheck, CirclePlay, CircleX, LucideIconData, PackageOpen, Undo2 } from 'lucide-angular';
import { Booking, BookingStatus, CatalogResource, Role } from '../models';

const booking = (id: number, status: BookingStatus, extra: Partial<Booking> = {}): Booking => ({
  id,
  resourceId: 100 + id,
  resourceNombre: `Recurso ${id}`,
  studentEmail: `alumno${id}@duocuc.cl`,
  purpose: 'Práctica',
  startTime: '2026-11-30T10:00:00',
  endTime: '2026-11-30T11:00:00',
  status,
  createdAt: '',
  updatedAt: '',
  ...extra,
});

function providers(roles: Role[], roleLabel = roles.join(' / ')) {
  return [
    provideRouter([]),
    provideHttpClient(),
    provideHttpClientTesting(),
    {
      provide: AuthService,
      useValue: {
        currentUser: () => ({ role: roleLabel, email: 'Luis@duocuc.cl' }),
        hasAnyRole: (...r: Role[]) => r.some((x) => roles.includes(x)),
      },
    },
  ];
}

describe('BookingsPageComponent', () => {
  let fixture: ComponentFixture<BookingsPageComponent>;
  let comp: BookingsPageComponent;
  let data: DataService;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';
  const buttons = () => Array.from(root().querySelectorAll('button'));
  const button = (label: string) => buttons().find((b) => b.textContent?.includes(label));
  const rowOf = (id: number) =>
    Array.from(root().querySelectorAll<HTMLTableRowElement>('tbody tr')).find((r) => r.textContent?.includes(`#${id}`))!;

  function create(roles: Role[], roleLabel?: string) {
    TestBed.configureTestingModule({ imports: [BookingsPageComponent], providers: providers(roles, roleLabel) });
    data = TestBed.inject(DataService);
    data.bookings.set([
      booking(1, 'SOLICITADA', { resourceNombre: 'Laboratorio de Química' }),
      booking(2, 'APROBADA', { studentEmail: 'luis@duocuc.cl' }),
      booking(3, 'DEVUELTA'),
    ]);
    fixture = TestBed.createComponent(BookingsPageComponent);
    comp = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('el técnico puede alternar entre todas las reservas y las suyas', () => {
    create(['TECNICO']);
    expect(root().querySelectorAll('tbody tr').length).toBe(3);

    button('Mis reservas')!.click();
    fixture.detectChanges();
    expect(root().querySelectorAll('tbody tr').length).toBe(1);
    expect(text()).toContain('luis@duocuc.cl');
    expect(text()).toContain('Todas (1)');
  });

  it('el estudiante ve "Mis Reservas", sin opción de ver las de otros', () => {
    create(['ESTUDIANTE']);
    expect(root().querySelector('h1')!.textContent).toContain('Mis Reservas');
    expect(button('Todas las reservas')).toBeUndefined();
  });

  it('lista las reservas con recurso, solicitante y estado legible', () => {
    create(['ADMIN']);
    expect(root().querySelectorAll('tbody tr').length).toBe(3);
    expect(text()).toContain('Laboratorio de Química');
    expect(text()).toContain('luis@duocuc.cl');
    expect(rowOf(1).textContent).toContain('Solicitada');
  });

  it('si el BFF no trae el nombre del recurso muestra "Recurso #id"', () => {
    create(['ADMIN']);
    data.bookings.set([booking(9, 'SOLICITADA', { resourceNombre: null, resourceId: 555 })]);
    fixture.detectChanges();
    expect(text()).toContain('Recurso #555');
  });

  it('los chips de estado muestran el conteo y filtran la tabla (clic de nuevo = todas)', () => {
    create(['ADMIN']);
    expect(button('Todas (3)')).toBeDefined();
    expect(button('Aprobada (1)')).toBeDefined();
    expect(button('Cancelada (0)')).toBeDefined();

    button('Aprobada (1)')!.click();
    fixture.detectChanges();
    expect(comp.filtered().map((b) => b.id)).toEqual([2]);

    button('Aprobada (1)')!.click();
    fixture.detectChanges();
    expect(comp.filterStatus()).toBe('ALL');
  });

  it('el buscador filtra por id, recurso o solicitante', () => {
    create(['ADMIN']);
    comp.search.set('química');
    expect(comp.filtered().map((b) => b.id)).toEqual([1]);
    comp.search.set('luis');
    expect(comp.filtered().map((b) => b.id)).toEqual([2]);
    comp.search.set('Recurso 3');
    expect(comp.filtered().map((b) => b.id)).toEqual([3]);
    comp.search.set('zzz');
    fixture.detectChanges();
    expect(text()).toContain('No hay reservas que coincidan con los filtros');
  });

  it('buscar por ID devuelve solo esa reserva (no las que contienen el número)', () => {
    create(['ADMIN']);
    // IDs 1, 10, 11 y 21; recursos 101, 110, 111, 121; correos alumno1@, alumno10@… todos contienen "1"
    data.bookings.set([booking(1, 'SOLICITADA'), booking(10, 'SOLICITADA'), booking(11, 'APROBADA'), booking(21, 'DEVUELTA')]);

    comp.search.set('1');
    expect(comp.filtered().map((b) => b.id)).toEqual([1]);
    comp.search.set(' #11 ');
    expect(comp.filtered().map((b) => b.id)).toEqual([11]);
    comp.search.set('99');
    fixture.detectChanges();
    expect(comp.filtered()).toEqual([]);
    expect(text()).toContain('No hay reservas que coincidan con los filtros');

    // Combinado con el chip de estado
    comp.search.set('1');
    comp.filterStatus.set('APROBADA');
    expect(comp.filtered()).toEqual([]);
  });

  it('al hacer clic en una reserva se despliega su detalle, y otro clic lo cierra', () => {
    create(['ADMIN']);
    rowOf(1).click();
    fixture.detectChanges();
    expect(text()).toContain('Reserva #1 — Detalle');

    rowOf(1).click();
    fixture.detectChanges();
    expect(text()).not.toContain('Reserva #1 — Detalle');
  });

  describe('orden por columnas', () => {
    const ids = () => comp.paged().map((b) => b.id);
    const header = (key: string) => root().querySelector<HTMLButtonElement>(`[data-sort="${key}"]`)!;
    const click = (key: string) => {
      header(key).click();
      fixture.detectChanges();
    };

    beforeEach(() => {
      create(['ADMIN']);
      data.bookings.set([
        booking(3, 'DEVUELTA', { resourceNombre: 'Laboratorio 10', studentEmail: 'beatriz@duocuc.cl', startTime: '2026-12-12T09:00:00' }),
        booking(1, 'CANCELADA', { resourceNombre: 'Ácido clorhídrico', studentEmail: 'zoe@duocuc.cl', startTime: '2026-12-10T15:00:00' }),
        booking(4, 'SOLICITADA', { resourceNombre: 'laboratorio 2', studentEmail: 'Ana@duocuc.cl', startTime: '2026-12-11T08:00:00' }),
        booking(2, 'EN_USO', { resourceNombre: 'Microscopio', studentEmail: 'carla@duocuc.cl', startTime: '2026-12-10T09:30:00' }),
      ]);
      fixture.detectChanges();
    });

    it('sin orden elegido respeta el orden original', () => {
      expect(ids()).toEqual([3, 1, 4, 2]);
      expect(root().querySelectorAll('th[aria-sort="none"]').length).toBe(6);
    });

    it('clic: ascendente, otro clic: descendente, otro: vuelve al original', () => {
      click('id');
      expect(ids()).toEqual([1, 2, 3, 4]);
      expect(header('id').closest('th')!.getAttribute('aria-sort')).toBe('ascending');

      click('id');
      expect(ids()).toEqual([4, 3, 2, 1]);
      expect(header('id').closest('th')!.getAttribute('aria-sort')).toBe('descending');

      click('id');
      expect(ids()).toEqual([3, 1, 4, 2]);
      expect(comp.sortKey()).toBeNull();
    });

    it('al cambiar de columna parte en ascendente', () => {
      click('id');
      click('id');
      click('student');
      expect(comp.sortDir()).toBe('asc');
      expect(ids()).toEqual([4, 3, 2, 1]); // Ana, beatriz, carla, zoe: sin distinguir mayúsculas
    });

    it('textos en orden español: ignora tildes y mayúsculas, y "2" va antes que "10"', () => {
      click('resource');
      expect(comp.paged().map((b) => b.resourceNombre)).toEqual([
        'Ácido clorhídrico', 'laboratorio 2', 'Laboratorio 10', 'Microscopio',
      ]);
    });

    it('fecha por fecha y hora real; estado según el flujo, no alfabético', () => {
      click('start');
      expect(ids()).toEqual([2, 1, 4, 3]);

      click('status');
      expect(comp.paged().map((b) => b.status)).toEqual(['SOLICITADA', 'EN_USO', 'DEVUELTA', 'CANCELADA']);
      click('status');
      expect(comp.paged().map((b) => b.status)).toEqual(['CANCELADA', 'DEVUELTA', 'EN_USO', 'SOLICITADA']);
    });

    it('ordena TODAS las reservas filtradas, no solo la página visible, y vuelve a la página 1', () => {
      data.bookings.set(Array.from({ length: 30 }, (_, i) => booking(i + 1, 'SOLICITADA')));
      comp.goToPage(3);
      click('id');
      click('id');
      expect(comp.currentPage()).toBe(1);
      expect(ids()).toEqual([30, 29, 28, 27, 26, 25, 24, 23, 22, 21]);
    });

    it('la tabla tiene anchos fijos: ordenar no cambia el ancho de las columnas', () => {
      const table = root().querySelector('table')!;
      expect(table.classList).toContain('table-fixed');
      const cols = Array.from(table.querySelectorAll('colgroup col')) as HTMLElement[];
      expect(cols.map((c) => c.style.width)).toEqual(['84px', '', '22%', '22%', '140px', '140px', '44px']);

      const widths = () => Array.from(table.querySelectorAll('th')).map((th) => th.getBoundingClientRect().width);
      const before = widths();
      click('resource');
      click('resource');
      expect(widths()).toEqual(before);
    });

    it('la fila de detalle abarca solo las columnas visibles según el ancho de la pantalla', () => {
      const ancho = spyOnProperty(window, 'innerWidth');
      for (const [px, columnas] of [[390, 4], [800, 5], [1280, 7]]) {
        ancho.and.returnValue(px);
        window.dispatchEvent(new Event('resize'));
        expect(comp.detailSpan()).withContext(`${px}px`).toBe(columnas);
      }
    });

    it('los textos largos se recortan con "…" y el texto completo queda en el title (hover)', () => {
      const largo = 'Laboratorio de Química Analítica Avanzada — Edificio A, Piso 1, Sala 104';
      data.bookings.set([booking(9, 'SOLICITADA', { resourceNombre: largo, purpose: 'Un propósito muy largo '.repeat(5) })]);
      fixture.detectChanges();

      const cell = root().querySelector<HTMLElement>('[data-cell="resource"]')!;
      expect(cell.classList).toContain('truncate');
      expect(cell.title).toBe(largo);
      expect(root().querySelector<HTMLElement>('[data-cell="purpose"]')!.title).toContain('Un propósito muy largo');
      expect(root().querySelector<HTMLElement>('[data-cell="student"]')!.title).toBe('alumno9@duocuc.cl');
    });

    it('el orden se combina con el filtro de estado', () => {
      comp.filterStatus.set('CANCELADA');
      click('id');
      expect(ids()).toEqual([1]);
    });
  });

  describe('paginación', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => booking(i + 1, i % 2 ? 'APROBADA' : 'SOLICITADA'));
    const rowIds = () =>
      Array.from(root().querySelectorAll('tbody tr')).map((r) => Number(/#(\d+)/.exec(r.textContent ?? '')?.[1]));
    const range = () => root().querySelector('[data-range]')?.textContent?.trim();
    const pageButtons = () =>
      Array.from(root().querySelectorAll('nav[aria-label="Paginación de reservas"] button, nav[aria-label="Paginación de reservas"] span[aria-hidden]'))
        .map((el) => el.getAttribute('aria-label')?.replace('Página ', '') ?? el.textContent!.trim())
        .filter((t) => !/anterior|siguiente/.test(t));

    beforeEach(() => {
      create(['ADMIN']);
      data.bookings.set(many(57));
      fixture.detectChanges();
    });

    it('muestra 10 filas por defecto, con el rango y los números de página', () => {
      expect(rowIds()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(range()).toBe('1–10 de 57');
      expect(pageButtons()).toEqual(['1', '2', '…', '6']);
    });

    it('se puede cambiar a 5 o 25 filas por página', () => {
      const select = root().querySelector<HTMLSelectElement>('#bookings-page-size')!;
      expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['5', '10', '25']);

      comp.pageSize.set(25);
      fixture.detectChanges();
      expect(rowIds().length).toBe(25);
      expect(range()).toBe('1–25 de 57');

      comp.pageSize.set(5);
      fixture.detectChanges();
      expect(rowIds()).toEqual([1, 2, 3, 4, 5]);
      expect(comp.totalPages()).toBe(12);
    });

    it('los botones navegan entre páginas y se desactivan en los extremos', () => {
      const prev = () => root().querySelector<HTMLButtonElement>('[aria-label="Página anterior"]')!;
      const next = () => root().querySelector<HTMLButtonElement>('[aria-label="Página siguiente"]')!;
      expect(prev().disabled).toBeTrue();

      next().click();
      fixture.detectChanges();
      expect(rowIds()[0]).toBe(11);
      expect(root().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('2');

      root().querySelector<HTMLButtonElement>('[aria-label="Página 6"]')!.click();
      fixture.detectChanges();
      expect(rowIds()).toEqual([51, 52, 53, 54, 55, 56, 57]);
      expect(range()).toBe('51–57 de 57');
      expect(next().disabled).toBeTrue();
      expect(pageButtons()).toEqual(['1', '…', '5', '6']);
    });

    it('buscar, filtrar o cambiar el tamaño vuelve a la página 1', () => {
      comp.goToPage(4);
      comp.filterStatus.set('APROBADA');
      expect(comp.currentPage()).toBe(1);

      comp.goToPage(2);
      comp.search.set('alumno');
      expect(comp.currentPage()).toBe(1);

      comp.goToPage(3);
      comp.pageSize.set(25);
      expect(comp.currentPage()).toBe(1);
    });

    it('si la lista se achica no queda en una página vacía', () => {
      comp.goToPage(6);
      data.bookings.set(many(12));
      fixture.detectChanges();
      expect(comp.currentPage()).toBe(2);
      expect(rowIds()).toEqual([11, 12]);
    });

    it('con pocas reservas muestra una sola página; sin resultados oculta el paginador', () => {
      data.bookings.set(many(3));
      fixture.detectChanges();
      expect(pageButtons()).toEqual(['1']);

      comp.search.set('zzz');
      fixture.detectChanges();
      expect(root().querySelector('nav[aria-label="Paginación de reservas"]')).toBeNull();
    });
  });

  describe('cambio de estado (solo TECNICO/ADMIN)', () => {
    it('ofrece solo las transiciones válidas de la máquina de estados', () => {
      create(['TECNICO']);
      rowOf(1).click();
      fixture.detectChanges();
      const transitions = buttons().filter((b) => b.textContent?.includes('→')).map((b) => b.textContent!.trim());
      expect(transitions).toEqual(['→ Aprobada', '→ Cancelada']);
    });

    it('un estado final no ofrece transiciones', () => {
      create(['ADMIN']);
      rowOf(3).click();
      fixture.detectChanges();
      expect(text()).toContain('Devuelta es un estado final');
    });

    it('al elegir una transición llama al backend y muestra la reserva actualizada', () => {
      create(['ADMIN']);
      spyOn(data, 'updateBookingStatus').and.returnValue(of(booking(1, 'APROBADA')));
      rowOf(1).click();
      fixture.detectChanges();

      button('→ Aprobada')!.click();
      fixture.detectChanges();

      expect(data.updateBookingStatus).toHaveBeenCalledWith(1, 'APROBADA');
      expect(comp.selected()?.status).toBe('APROBADA');
      expect(comp.changingStatus()).toBeFalse();
    });

    it('si el backend rechaza el cambio (p. ej. 409 sin stock) muestra su mensaje', () => {
      spyOn(console, 'error');
      create(['ADMIN']);
      spyOn(data, 'updateBookingStatus').and.returnValue(
        throwError(() => ({ status: 409, error: { message: 'No hay stock disponible' } }))
      );
      rowOf(1).click();
      fixture.detectChanges();
      button('→ Aprobada')!.click();
      fixture.detectChanges();

      expect(text()).toContain('No hay stock disponible');
      expect(comp.changingStatus()).toBeFalse();
      expect(TestBed.inject(ToastService).toasts()[0]).toEqual(
        jasmine.objectContaining({ type: 'error', message: 'Reserva #1: No hay stock disponible' })
      );
    });

    describe('toast al cambiar de estado, con ícono propio por estado', () => {
      const cases: [BookingStatus, string, string, 'success' | 'warning', LucideIconData][] = [
        ['APROBADA', 'fue aprobada', 'text-green-600', 'success', CircleCheck],
        ['EN_PREPARACION', 'pasó a preparación', 'text-blue-500', 'success', PackageOpen],
        ['EN_USO', 'quedó en uso', 'text-sky-500', 'success', CirclePlay],
        ['DEVUELTA', 'fue devuelta', 'text-gray-500', 'success', Undo2],
        ['CANCELADA', 'fue cancelada', 'text-red-500', 'warning', CircleX],
      ];
      cases.forEach(([status, text, color, type, icon]) =>
        it(`${status}: "${text}" en un toast ${type === 'warning' ? 'ámbar' : 'verde'}`, () => {
          create(['ADMIN']);
          spyOn(data, 'updateBookingStatus').and.returnValue(
            of(booking(1, status, { resourceNombre: 'Microscopio Zeiss' }))
          );
          comp.changeStatus(1, status);

          const [t] = TestBed.inject(ToastService).toasts();
          expect(t.message).toBe(`La reserva #1 (Microscopio Zeiss) ${text}.`);
          expect(t.type).toBe(type);
          expect(t.iconColor).toBe(color);
          expect(t.icon).toBe(icon);
        })
      );
    });

    it('un ESTUDIANTE ve el detalle pero no puede cambiar el estado', () => {
      create(['ESTUDIANTE']);
      rowOf(1).click();
      fixture.detectChanges();
      expect(text()).toContain('Reserva #1 — Detalle');
      expect(buttons().some((b) => b.textContent?.includes('→'))).toBeFalse();
    });
  });

  describe('crear reservas', () => {
    it('ESTUDIANTE/TECNICO/ADMIN ven "Nueva Reserva" y abre el modal', () => {
      create(['ESTUDIANTE']);
      button('Nueva Reserva')!.click();
      fixture.detectChanges();
      expect(root().querySelector('app-new-reservation-modal')).not.toBeNull();
    });

    it('un AUDITOR tiene acceso de solo lectura', () => {
      create(['AUDITOR'], 'Auditor');
      expect(button('Nueva Reserva')).toBeUndefined();
      expect(text()).toContain('Tu rol (Auditor) tiene acceso de solo lectura a las reservas');
    });

    it('al guardar crea la reserva, cierra el modal y refresca la lista', () => {
      create(['ESTUDIANTE']);
      spyOn(data, 'createBooking').and.returnValue(of(booking(10, 'SOLICITADA')));
      spyOn(data, 'refreshBookings');
      comp.showModal.set(true);
      const payload = { resourceId: 1, purpose: 'x', startTime: 'a', endTime: 'b' };

      comp.onSaved(payload);

      expect(data.createBooking).toHaveBeenCalledWith(payload);
      expect(comp.showModal()).toBeFalse();
      expect(data.refreshBookings).toHaveBeenCalled();
      expect(TestBed.inject(ToastService).toasts().map((t) => t.type)).toEqual(['success']);
    });

    it('si crear falla el modal queda abierto y un toast muestra el mensaje del backend', () => {
      spyOn(console, 'error');
      create(['ESTUDIANTE']);
      spyOn(data, 'createBooking').and.returnValue(
        throwError(() => ({ status: 400, error: { message: 'startTime no puede estar en el pasado' } }))
      );
      comp.showModal.set(true);
      comp.onSaved({ resourceId: 1, purpose: 'x', startTime: 'a', endTime: 'b' });
      expect(comp.showModal()).toBeTrue();
      const [t] = TestBed.inject(ToastService).toasts();
      expect(t.type).toBe('error');
      expect(t.message).toContain('startTime no puede estar en el pasado');
    });
  });
});

describe('NewReservationModalComponent', () => {
  let fixture: ComponentFixture<NewReservationModalComponent>;
  let modal: NewReservationModalComponent;
  let data: DataService;

  const resources = [
    { id: 101, name: 'Impresora 3D Ultimaker', labName: 'Laboratorio A102', labId: 1, resourceType: 'EQUIPO' },
    { id: 205, name: 'Microscopio Zeiss', labName: 'Laboratorio B204', labId: 2, resourceType: 'EQUIPO' },
  ] as CatalogResource[];

  // Reloj fijo: jueves 10-12-2026 15:20 (hora local)
  const NOW = new Date(2026, 11, 10, 15, 20);
  const toasts = () => TestBed.inject(ToastService).toasts();
  const input = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`#${id}`)!;
  const errorText = (field: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-error="${field}"]`)?.textContent?.trim();

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(NOW);
    TestBed.configureTestingModule({ imports: [NewReservationModalComponent], providers: providers(['ESTUDIANTE']) });
    data = TestBed.inject(DataService);
    spyOn(data, 'loadResources');
    data.resources.set(resources);
    fixture = TestBed.createComponent(NewReservationModalComponent);
    modal = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().uninstall();
  });

  it('al abrirse refresca el catálogo', () => {
    expect(data.loadResources).toHaveBeenCalled();
  });

  it('busca recursos por nombre o laboratorio', () => {
    modal.resourceSearch = 'b204';
    expect(modal.filteredResources().map((r) => r.id)).toEqual([205]);
    modal.resourceSearch = '';
    expect(modal.filteredResources().length).toBe(2);
  });

  it('seguir escribiendo después de elegir invalida la selección', () => {
    modal.selectResource(resources[0]);
    expect(modal.selectedResource()?.id).toBe(101);
    modal.resourceSearch = 'Impresora 3D Ulti';
    modal.onResourceSearchChange();
    expect(modal.selectedResource()).toBeNull();
  });

  it('no se puede enviar sin recurso o sin propósito', () => {
    modal.purpose = 'Práctica';
    expect(modal.canSubmit()).toBeFalse();
    modal.selectResource(resources[0]);
    modal.purpose = '   ';
    expect(modal.canSubmit()).toBeFalse();
    modal.purpose = 'Práctica';
    expect(modal.canSubmit()).toBeTrue();
  });

  function fillValid() {
    modal.selectResource(resources[0]);
    modal.purpose = 'x';
  }
  function submitted(): unknown[] {
    const emitted: unknown[] = [];
    modal.saved.subscribe((p) => emitted.push(p));
    modal.submit();
    fixture.detectChanges();
    return emitted;
  }

  it('por defecto propone hoy, desde la próxima hora en punto y por una hora (en hora local)', () => {
    expect(modal.date).toBe('2026-12-10');
    expect(modal.startHour).toBe('16:00');
    expect(modal.endHour).toBe('17:00');
  });

  it('cerca de medianoche propone mañana de 09:00 a 10:00', () => {
    jasmine.clock().mockDate(new Date(2026, 11, 10, 23, 30));
    const late = TestBed.createComponent(NewReservationModalComponent);
    const c = late.componentInstance;
    expect([c.date, c.startHour, c.endHour]).toEqual(['2026-12-11', '09:00', '10:00']);
    late.destroy();
  });

  it('los inputs no permiten elegir fechas ni horas pasadas (atributo min)', () => {
    expect(input('booking-date').min).toBe('2026-12-10');
    expect(input('booking-start').min).toBe('15:20');
    expect(input('booking-end').min).toBe('16:00');

    modal.date = '2026-12-11';
    fixture.detectChanges();
    expect(input('booking-start').min).toBe('');
    expect(input('booking-end').min).toBe('16:00');
  });

  it('una fecha anterior a hoy se marca en rojo y no se envía', () => {
    fillValid();
    modal.date = '2026-12-09';
    const emitted = submitted();

    expect(emitted).toEqual([]);
    expect(errorText('date')).toBe('La fecha no puede ser anterior a hoy.');
    expect(input('booking-date').classList).toContain('border-red-500');
    expect(input('booking-date').getAttribute('aria-invalid')).toBe('true');
    expect(toasts()[0].type).toBe('error');
  });

  it('una hora de inicio inferior a la actual se marca en rojo, con toast, y no se envía', () => {
    fillValid();
    modal.startHour = '15:00';
    modal.endHour = '16:00';
    const emitted = submitted();

    expect(emitted).toEqual([]);
    expect(modal.error()).toBe('La hora de inicio no puede ser inferior a la hora actual.');
    expect(errorText('start')).toBe('La hora de inicio no puede ser inferior a la hora actual.');
    expect(input('booking-start').classList).toContain('border-red-500');
    expect(input('booking-end').classList).not.toContain('border-red-500');
    expect(toasts().map((t) => t.message)).toEqual(['La fecha y hora no pueden ser inferiores a la hora actual.']);
  });

  it('caso borde: si se espera hasta que la hora elegida pase, al enviar se rechaza con toast', () => {
    fillValid();
    modal.startHour = '15:30';
    modal.endHour = '16:30';
    fixture.detectChanges();
    expect(input('booking-start').classList).not.toContain('border-red-500');

    // El usuario deja el formulario abierto 15 minutos
    jasmine.clock().mockDate(new Date(2026, 11, 10, 15, 35));
    const emitted = submitted();

    expect(emitted).toEqual([]);
    expect(input('booking-start').classList).toContain('border-red-500');
    expect(toasts()[0].message).toBe('La fecha y hora no pueden ser inferiores a la hora actual.');
  });

  it('el campo se pone rojo solo al pasar el tiempo, sin tocar el formulario', () => {
    modal.startHour = '15:21';
    modal.endHour = '16:00';
    fixture.detectChanges();
    expect(input('booking-start').classList).not.toContain('border-red-500');

    jasmine.clock().tick(2 * 60 * 1000); // el intervalo de 30 s refresca la hora actual
    fixture.detectChanges();
    expect(input('booking-start').classList).toContain('border-red-500');
  });

  it('rechaza un horario donde el término no es posterior al inicio', () => {
    fillValid();
    modal.startHour = '18:00';
    modal.endHour = '18:00';
    const emitted = submitted();

    expect(emitted).toEqual([]);
    expect(modal.error()).toBe('La hora de término debe ser posterior a la hora de inicio.');
    expect(input('booking-end').classList).toContain('border-red-500');
    expect(input('booking-start').classList).not.toContain('border-red-500');
    expect(toasts()[0].message).toBe('La hora de término debe ser posterior a la hora de inicio.');
  });

  it('emite el body del contrato POST /api/bookings (sin studentEmail: lo pone el backend)', () => {
    modal.selectResource(resources[1]);
    modal.date = '2026-12-11';
    modal.startHour = '09:00';
    modal.endHour = '10:30';
    modal.purpose = '  Microscopía  ';

    const emitted = submitted();

    expect(emitted).toEqual([
      { resourceId: 205, purpose: 'Microscopía', startTime: '2026-12-11T09:00:00', endTime: '2026-12-11T10:30:00' },
    ]);
    expect(toasts()).toEqual([]);
  });

  it('hoy a una hora posterior a la actual sí se permite', () => {
    fillValid();
    modal.startHour = '15:25';
    modal.endHour = '16:00';
    expect(submitted().length).toBe(1);
  });

  it('etiqueta legible del tipo de recurso', () => {
    expect(modal.resourceTypeLabel('SALA')).toBe('Sala');
    expect(modal.resourceTypeLabel('INSUMO')).toBe('Insumo');
  });
});
