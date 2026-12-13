import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient, withInterceptorsFromDi, HTTP_INTERCEPTORS } from '@angular/common/http';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import {
  MSAL_GUARD_CONFIG,
  MSAL_INSTANCE,
  MSAL_INTERCEPTOR_CONFIG,
  MsalBroadcastService,
  MsalGuard,
  MsalInterceptor,
  MsalService,
} from '@azure/msal-angular';

import { routes } from './app.routes';
import { msalGuardConfigFactory } from '../msal-guard-config';
import { msalInstanceFactory } from '../msal-config';
import { msalInterceptorConfigFactory } from '../msal-interceptor-config';
import { AuthInterceptor } from './services/auth.interceptor';
import { provideMsalStartup } from './msal-startup';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(), // el :id de /scan/:id llega como input
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })
    ),
    provideHttpClient(withInterceptorsFromDi()),
    provideCharts(withDefaultRegisterables()),
    { provide: MSAL_INSTANCE, useFactory: msalInstanceFactory},
    { provide: MSAL_GUARD_CONFIG, useFactory: msalGuardConfigFactory },
    provideMsalStartup(),

    { provide: MSAL_INTERCEPTOR_CONFIG, useFactory: msalInterceptorConfigFactory },
    { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }, // errores 401/403
    { provide: HTTP_INTERCEPTORS, useClass: MsalInterceptor, multi: true }, // agrega el access token

    MsalGuard,
    MsalService,
    MsalBroadcastService
  ],
};
