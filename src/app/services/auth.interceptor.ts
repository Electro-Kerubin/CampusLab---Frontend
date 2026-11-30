import { Injectable, inject } from '@angular/core';
import {
  HttpInterceptor,
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpErrorResponse,
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { MsalService } from '@azure/msal-angular';
import { Router } from '@angular/router';

/** Solo maneja errores de autorización; el token lo agrega MsalInterceptor. */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private readonly msalService = inject(MsalService);
  private readonly router = inject(Router);

  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    return next.handle(req).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          console.error('❌ Token rechazado por el servidor (401)');
          this.msalService.logoutRedirect().subscribe();
          this.router.navigate(['/login']);
        } else if (error.status === 403) {
          console.error('❌ Sin permisos para acceder a este recurso (403)');
          this.router.navigate(['/dashboard']);
        }
        return throwError(() => error);
      })
    );
  }
}
