//PARA TESTING
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CatalogPageComponent } from './catalog-page.component';
import { DataService } from '../services/data.service';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { CatalogResource, Lab, Role } from '../models';

const lab = (id: number, name: string, location: string | null = null): Lab =>
  ({ id, name, location, capacity: 10, createdAt: '' });

const res = (id: number, extra: Partial<CatalogResource>) =>
  ({
    id,
    labId: 1,
    labName: 'Laboratorio A102',
    name: `Recurso ${id}`,
    resourceType: 'EQUIPO',
    status: 'DISPONIBLE',
    quantityTotal: 4,
    quantityAvailable: 2,
    reorderThreshold: 1,
    unitOfMeasure: null,
    ...extra,
  }) as CatalogResource;

describe('CatalogPageComponent', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let comp: CatalogPageComponent;
  let data: DataService;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';
  const button = (label: string) =>
    Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.includes(label));

  function create(roles: Role[], roleLabel = roles.join(' / ')) {
    TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({ role: roleLabel }),
            hasRole: (r: Role) => roles.includes(r),
            hasAnyRole: (...r: Role[]) => r.some((x) => roles.includes(x)),
          },
        },
      ],
    });
    data = TestBed.inject(DataService);
    data.labs.set([lab(1, 'Laboratorio A102', 'Edificio A'), lab(2, 'Sala Cómputo C1', 'Edificio C')]);
    data.resources.set([
      res(10, { name: 'Microscopio Zeiss' }),
      res(20, { name: 'Guantes', resourceType: 'INSUMO', quantityAvailable: 2, reorderThreshold: 5, unitOfMeasure: 'caja' }),
      res(21, { name: 'Filamento PLA', resourceType: 'INSUMO', quantityAvailable: 12, reorderThreshold: 5, unitOfMeasure: 'kg' }),
    ]);
    fixture = TestBed.createComponent(CatalogPageComponent);
    comp = fixture.componentInstance;
    fixture.detectChanges();
  }

  function goToTab(tab: 'labs' | 'equipment' | 'supplies') {
    comp.tab.set(tab);
    fixture.detectChanges();
  }

  it('las pestañas muestran el conteo de labs, equipos e insumos', () => {
    create(['ADMIN']);
    expect(comp.tabs().map((t) => [t.label, t.count])).toEqual([
      ['Laboratorios', 2],
      ['Equipos', 1],
      ['Insumos', 2],
    ]);
  });

  it('el buscador filtra laboratorios por nombre o ubicación y cambia el placeholder por pestaña', () => {
    create(['ADMIN']);
    comp.search.set('edificio c');
    fixture.detectChanges();
    expect(text()).toContain('Sala Cómputo C1');
    expect(text()).not.toContain('Laboratorio A102');

    goToTab('supplies');
    expect(comp.searchPlaceholder()).toBe('Buscar insumos...');
  });

  it('el buscador ignora tildes y mayúsculas (quimica encuentra Química)', () => {
    create(['ADMIN']);
    data.labs.set([
      lab(1, 'Laboratorio de Química Analítica'),
      lab(2, 'Laboratorio de Física'),
      lab(3, 'LABORATORIO DE QUIMICA ORGANICA'),
    ]);
    comp.search.set('quimica');
    expect(comp.filteredLabs().map((l) => l.id)).toEqual([1, 3]);
    comp.search.set('FÍSICA');
    expect(comp.filteredLabs().map((l) => l.id)).toEqual([2]);
    comp.search.set('computo');
    data.labs.set([lab(4, 'Sala Cómputo C1')]);
    expect(comp.filteredLabs().map((l) => l.id)).toEqual([4]);
  });

  it('en equipos e insumos también busca por laboratorio, sin tildes', () => {
    create(['ADMIN']);
    data.resources.set([
      res(20, { name: 'Balanza analítica', labName: 'Laboratorio de Química' }),
      res(21, { name: 'Osciloscopio', labName: 'Laboratorio de Electrónica' }),
    ]);
    comp.search.set('quimica');
    expect(comp.filteredEquipment().map((r) => r.id)).toEqual([20]);
    comp.search.set('analitica');
    expect(comp.filteredEquipment().map((r) => r.id)).toEqual([20]);
  });

  it('marca "Stock bajo" los insumos en o bajo su umbral de reposición', () => {
    create(['ADMIN']);
    goToTab('supplies');
    const rows = Array.from(root().querySelectorAll('tbody tr'));
    const row = (name: string) => rows.find((r) => r.textContent?.includes(name))!.textContent!;

    expect(row('Guantes')).toContain('Stock bajo');
    expect(row('Filamento PLA')).toContain('OK');
  });

  it('muestra el stock disponible/total y el estado legible de los equipos', () => {
    create(['ADMIN']);
    goToTab('equipment');
    expect(text()).toContain('2/4');
    expect(text()).toContain('Disponible');
    expect(comp.stockPct({ quantityAvailable: 2, quantityTotal: 4 })).toBe(50);
    expect(comp.stockPct({ quantityAvailable: 2, quantityTotal: null })).toBe(0);
  });

  describe('permisos por rol (iguales a @PreAuthorize del backend)', () => {
    it('ADMIN: puede agregar al catálogo y ajustar stock', () => {
      create(['ADMIN'], 'Administrador');
      expect(button('Agregar Laboratorio')).toBeDefined();
      expect(text()).not.toContain('solo lectura');
      goToTab('equipment');
      expect(button('Agregar Recurso')).toBeDefined();
      expect(button('Ajustar stock')).toBeDefined();
    });

    it('TECNICO: solo lectura del catálogo, sin ajustar stock (el backend solo lo permite a ADMIN)', () => {
      create(['TECNICO'], 'Técnico');
      expect(text()).toContain('Tu rol (Técnico) tiene acceso de solo lectura al catálogo');
      expect(button('Agregar')).toBeUndefined();
      goToTab('equipment');
      expect(button('Ajustar stock')).toBeUndefined();
    });

    it('ESTUDIANTE: ni agrega ni ajusta stock', () => {
      create(['ESTUDIANTE']);
      goToTab('supplies');
      expect(button('Agregar')).toBeUndefined();
      expect(button('Ajustar stock')).toBeUndefined();
    });
  });

  it('el botón de crear abre el modal según la pestaña: laboratorio o recurso del tipo activo', () => {
    create(['ADMIN']);
    button('Agregar Laboratorio')!.click();
    fixture.detectChanges();
    expect(comp.showLabModal()).toBeTrue();
    expect(root().querySelector('app-new-lab-modal')).not.toBeNull();

    comp.showLabModal.set(false);
    goToTab('supplies');
    button('Agregar Recurso')!.click();
    fixture.detectChanges();
    expect(comp.showResourceModal()).toBeTrue();
    expect(comp.activeResourceType()).toBe('INSUMO');
  });

  describe('ajustar stock (modal)', () => {
    const modal = () => root().querySelector('app-adjust-stock-modal');
    const input = () => root().querySelector<HTMLInputElement>('#adjust-stock-delta')!;
    const accept = () => Array.from(root().querySelectorAll<HTMLButtonElement>('app-adjust-stock-modal button')).find((b) => b.textContent?.includes('Aceptar'))!;
    const type = (value: string) => {
      input().value = value;
      input().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    beforeEach(() => {
      create(['ADMIN']);
      goToTab('supplies');
      spyOn(window, 'prompt'); // ya no se usa el prompt del navegador
    });

    it('"Ajustar stock" abre el modal con título, el recurso y su stock actual', () => {
      button('Ajustar stock')!.click();
      fixture.detectChanges();
      expect(modal()).not.toBeNull();
      expect(modal()!.textContent).toContain('Ajustar stock');
      expect(modal()!.textContent).toContain('Guantes');
      expect(modal()!.querySelector('[data-current]')!.textContent).toContain('2 de 4 caja');
      expect(window.prompt).not.toHaveBeenCalled();
    });

    it('Aceptar envía el ajuste, cierra el modal y avisa con un toast', () => {
      spyOn(data, 'adjustStock').and.returnValue(of({ quantityAvailable: 1 } as CatalogResource));
      button('Ajustar stock')!.click();
      fixture.detectChanges();

      root().querySelector<HTMLButtonElement>('[data-mode=remove]')!.click();
      fixture.detectChanges();
      type('1');
      const reason = root().querySelector<HTMLSelectElement>('#adjust-stock-reason')!;
      reason.value = 'Consumo en práctica';
      reason.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      accept().click();
      fixture.detectChanges();

      expect(data.adjustStock).toHaveBeenCalledWith(20, { delta: -1, note: 'Consumo en práctica' });
      expect(modal()).toBeNull();
      expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Se restaron 1 caja a «Guantes». Disponible: 2 → 1.');
    });

    it('Cancelar cierra sin llamar al backend', () => {
      spyOn(data, 'adjustStock');
      button('Ajustar stock')!.click();
      fixture.detectChanges();
      type('3');
      Array.from(root().querySelectorAll<HTMLButtonElement>('app-adjust-stock-modal button'))
        .find((b) => b.textContent?.includes('Cancelar'))!
        .click();
      fixture.detectChanges();

      expect(modal()).toBeNull();
      expect(data.adjustStock).not.toHaveBeenCalled();
    });

    it('si el backend rechaza el ajuste, el modal queda abierto y el motivo sale en un toast', () => {
      spyOn(console, 'error');
      spyOn(data, 'adjustStock').and.returnValue(throwError(() => ({ error: { message: 'Stock insuficiente' } })));
      comp.openAdjustStock(data.resources()[1]);
      fixture.detectChanges();
      root().querySelector<HTMLButtonElement>('[data-mode=count]')!.click();
      fixture.detectChanges();
      type('0');
      accept().click();
      fixture.detectChanges();

      expect(modal()).not.toBeNull();
      expect(comp.adjusting()).toBeFalse();
      expect(TestBed.inject(ToastService).toasts()[0]).toEqual(
        jasmine.objectContaining({ type: 'error', message: 'No se pudo ajustar el stock: Stock insuficiente' })
      );
    });
  });

  describe('guardar desde los modales', () => {
    const toasts = () => TestBed.inject(ToastService).toasts();
    beforeEach(() => {
      create(['ADMIN']);
      spyOn(console, 'error');
    });

    it('laboratorio creado: cierra el modal', () => {
      spyOn(data, 'createLab').and.returnValue(of(lab(3, 'Nuevo')));
      comp.showLabModal.set(true);
      comp.onLabSaved({ name: 'Nuevo', capacity: 5 });
      expect(data.createLab).toHaveBeenCalledWith({ name: 'Nuevo', capacity: 5 });
      expect(comp.showLabModal()).toBeFalse();
      expect(toasts()).toEqual([jasmine.objectContaining({ type: 'success', message: 'Laboratorio «Nuevo» creado correctamente.' })]);
    });

    it('error al crear laboratorio: deja el modal abierto y explica el motivo (también en un toast)', () => {
      spyOn(data, 'createLab').and.returnValue(throwError(() => ({ status: 403 })));
      comp.showLabModal.set(true);
      comp.onLabSaved({ name: 'Nuevo', capacity: 5 });
      expect(comp.showLabModal()).toBeTrue();
      expect(comp.actionError()).toContain('No se pudo crear el laboratorio');
      expect(toasts()[0].type).toBe('error');
    });

    it('equipo creado: toast de éxito con su nombre', () => {
      spyOn(data, 'createResource').and.returnValue(of({ name: 'Microscopio Zeiss' } as CatalogResource));
      comp.onResourceSaved({ labId: 1, categoryId: 1, name: 'Microscopio Zeiss', resourceType: 'EQUIPO' });
      expect(toasts().map((t) => t.message)).toEqual(['Equipo «Microscopio Zeiss» creado correctamente.']);
    });

    it('insumo creado: toast de éxito con su nombre', () => {
      spyOn(data, 'createResource').and.returnValue(of({ name: 'Guantes' } as CatalogResource));
      comp.onResourceSaved({ labId: 1, categoryId: 1, name: 'Guantes', resourceType: 'INSUMO', unitOfMeasure: 'caja' });
      expect(toasts().map((t) => t.message)).toEqual(['Insumo «Guantes» creado correctamente.']);
    });

    it('recurso creado: cierra el modal; con error muestra el mensaje del backend', () => {
      const payload = { labId: 1, categoryId: 1, name: 'X', resourceType: 'EQUIPO' as const };
      const create$ = spyOn(data, 'createResource').and.returnValue(of({} as CatalogResource));
      comp.showResourceModal.set(true);
      comp.onResourceSaved(payload);
      expect(comp.showResourceModal()).toBeFalse();

      create$.and.returnValue(throwError(() => ({ error: { message: "Los INSUMOS requieren 'unitOfMeasure'" } })));
      comp.showResourceModal.set(true);
      comp.onResourceSaved(payload);
      expect(comp.showResourceModal()).toBeTrue();
      expect(comp.actionError()).toBe("Los INSUMOS requieren 'unitOfMeasure'");
      expect(toasts().at(-1)).toEqual(jasmine.objectContaining({ type: 'error', message: "Los INSUMOS requieren 'unitOfMeasure'" }));
    });
  });
});
