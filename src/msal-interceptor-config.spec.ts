//PARA TESTING
import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MSAL_INTERCEPTOR_CONFIG, MsalInterceptor, MsalService } from '@azure/msal-angular';
import { of } from 'rxjs';
import { msalInterceptorConfigFactory } from './msal-interceptor-config';
import { environment } from './environments/environment';
import { accountWithRoles, createMsalMock, provideMsalMock } from './testing/msal-testing';

describe('MsalInterceptor con la configuración de CampusLab', () => {
  const API = environment.apiUrl;
  let http: HttpClient;
  let backend: HttpTestingController;
  let acquire: jasmine.Spy;

  beforeEach(() => {
    const msal = createMsalMock([accountWithRoles(['ADMIN'])]);
    acquire = jasmine.createSpy('acquireTokenSilent').and.returnValue(of({ accessToken: 'access-123' }));
    const noop = () => undefined;
    const logger = { verbose: noop, info: noop, infoPii: noop, warning: noop, error: noop, errorPii: noop };
    Object.assign(msal.service as unknown as Record<string, unknown>, {
      acquireTokenSilent: acquire,
      getLogger: () => logger,
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: MSAL_INTERCEPTOR_CONFIG, useFactory: msalInterceptorConfigFactory },
        { provide: HTTP_INTERCEPTORS, useClass: MsalInterceptor, multi: true },
        ...provideMsalMock(msal),
      ],
    });
    TestBed.inject(MsalService);
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  function authorizationFor(url: string): string | null {
    http.get(url).subscribe();
    const req = backend.expectOne(url);
    const header = req.request.headers.get('Authorization');
    req.flush([]);
    return header;
  }

  for (const path of ['/bookings', '/bookings?status=APROBADA', '/bookings/1/status', '/report/cycle-time']) {
    it(`${path} lleva el access token pedido con el scope de la API`, () => {
      expect(authorizationFor(`${API}${path}`)).toBe('Bearer access-123');
      expect(acquire.calls.mostRecent().args[0].scopes).toEqual([environment.azure.apiScope]);
    });
  }

  it('las rutas públicas salen sin token', () => {
    expect(authorizationFor(`${API}/public/health`)).toBeNull();
    expect(acquire).not.toHaveBeenCalled();
  });

  it('el token no se envía a otros dominios', () => {
    expect(authorizationFor('https://otro-dominio.example.com/api/bookings')).toBeNull();
    expect(acquire).not.toHaveBeenCalled();
  });
});
