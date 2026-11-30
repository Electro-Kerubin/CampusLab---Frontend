import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PageId } from '../models';
import { AuthService } from '../services/auth.service';
import { SCREEN_ROLES } from '../services/permissions';
import { landingPath } from './landing';

/** Impide abrir una pantalla sin el rol necesario (también escribiendo la URL): lleva al inicio del usuario. */
export function roleGuard(page: PageId): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.hasAnyRole(...SCREEN_ROLES[page]) || router.parseUrl(landingPath(auth));
  };
}
