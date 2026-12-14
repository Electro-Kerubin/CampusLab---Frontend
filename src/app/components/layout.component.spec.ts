//PARA TESTING
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { LayoutComponent } from './layout.component';
import { AuthService } from '../services/auth.service';
import { AppUser, Role } from '../models';

describe('LayoutComponent', () => {
  let userRoles: Role[];
  let fixture: ComponentFixture<LayoutComponent>;
  let comp: LayoutComponent;
  let auth: { currentUser: ReturnType<typeof signal<AppUser | null>>; logout: jasmine.Spy; hasAnyRole: (...r: Role[]) => boolean };
  let router: Router;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';

  beforeEach(() => {
    userRoles = ['ADMIN'];
    auth = {
      currentUser: signal<AppUser | null>({
        name: 'Carmen Vidal',
        email: 'carmen.vidal@duocuc.cl',
        avatar: 'CV',
        role: 'Administrador',
        roles: ['ADMIN'],
      }),
      logout: jasmine.createSpy('logout').and.resolveTo(),
      hasAnyRole: (...r: Role[]) => r.some((x) => userRoles.includes(x)),
    };
    TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(LayoutComponent);
    comp = fixture.componentInstance;
    fixture.detectChanges();
  });

  const menuFor = (roles: Role[]) => {
    userRoles = roles;
    const other = TestBed.createComponent(LayoutComponent);
    other.detectChanges();
    return Array.from((other.nativeElement as HTMLElement).querySelectorAll('nav a'), (a) => a.textContent?.trim());
  };

  it('el menú muestra solo las pantallas que permite el rol', () => {
    expect(menuFor(['TECNICO'])).toEqual(['Dashboard', 'Reservas', 'Calendario', 'Escanear QR', 'Catálogo de Recursos', 'Reportería']);
    expect(menuFor(['ESTUDIANTE'])).toEqual(['Dashboard', 'Reservas']);
    expect(menuFor(['AUDITOR'])).toEqual(['Dashboard', 'Auditoría']);
  });

  it('muestra las 7 secciones de navegación con sus rutas', () => {
    const links = Array.from(root().querySelectorAll('nav a')).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Dashboard', '/dashboard'],
      ['Reservas', '/bookings'],
      ['Calendario', '/calendar'],
      ['Escanear QR', '/scan'],
      ['Catálogo de Recursos', '/catalog'],
      ['Reportería', '/reports'],
      ['Auditoría', '/audit'],
    ]);
  });

  it('en celular, el botón de menú abre las secciones y elegir una lo cierra', () => {
    const boton = root().querySelector<HTMLButtonElement>('[data-menu]')!;
    const nav = root().querySelector('nav')!;
    expect(nav.classList).toContain('hidden');

    boton.click();
    fixture.detectChanges();
    expect(nav.classList).not.toContain('hidden');
    expect(boton.getAttribute('aria-expanded')).toBe('true');

    nav.querySelector('a')!.click();
    fixture.detectChanges();
    expect(nav.classList).toContain('hidden');
  });

  it('muestra el usuario de la sesión: iniciales, nombre y rol', () => {
    expect(text()).toContain('CV');
    expect(text()).toContain('Carmen Vidal');
    expect(text()).toContain('Administrador');
  });

  it('"Cerrar sesión" cierra la sesión en Microsoft y vuelve al login', async () => {
    comp.toggleMenu();
    fixture.detectChanges();
    expect(text()).toContain('carmen.vidal@duocuc.cl');

    const logoutBtn = Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.includes('Cerrar sesión'))!;
    logoutBtn.click();
    await fixture.whenStable();

    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(comp.menuOpen).toBeFalse();
  });
});
