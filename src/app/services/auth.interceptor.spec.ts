//PARA TESTING
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthInterceptor } from './auth.interceptor';
import { MsalMock, accountWithRoles, createMsalMock, provideMsalMock } from '../../testing/msal-testing';

describe('AuthInterceptor', () => {
  const URL = 'http://localhost:8080/api/bookings';

  let msal: MsalMock;
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    spyOn(console, 'error');
    msal = createMsalMock([accountWithRoles(['ADMIN'])]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        ...provideMsalMock(msal),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => backend.verify());

  it('no agrega Authorization por su cuenta (eso lo hace MsalInterceptor)', () => {
    http.get(URL).subscribe();
    const req = backend.expectOne(URL);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });

  describe('errores del backend', () => {
    function request(status: number): unknown {
      let error: unknown;
      http.get(URL).subscribe({ error: (e) => (error = e) });
      backend.expectOne(URL).flush({}, { status, statusText: 'x' });
      flushMicrotasks();
      return error;
    }

    it('401: cierra la sesión en Microsoft, va a /login y propaga el error', fakeAsync(() => {
      const error = request(401) as { status: number };
      expect(msal.spies.logoutRedirect).toHaveBeenCalledTimes(1);
      expect(router.navigate).toHaveBeenCalledWith(['/login']);
      expect(error.status).toBe(401);
    }));

    it('403: no cierra sesión, vuelve al dashboard y propaga el error', fakeAsync(() => {
      const error = request(403) as { status: number };
      expect(msal.spies.logoutRedirect).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
      expect(error.status).toBe(403);
    }));

    it('500: solo propaga el error, sin navegar ni cerrar sesión', fakeAsync(() => {
      const error = request(500) as { status: number };
      expect(router.navigate).not.toHaveBeenCalled();
      expect(msal.spies.logoutRedirect).not.toHaveBeenCalled();
      expect(error.status).toBe(500);
    }));
  });
});
