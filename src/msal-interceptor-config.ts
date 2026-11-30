import { MsalInterceptorConfiguration } from '@azure/msal-angular';
import { InteractionType } from '@azure/msal-browser';
import { environment } from './environments/environment';

/**
 * Qué peticiones llevan access token (MsalInterceptor). Lo que no está en el mapa
 * sale sin token, así que el token nunca viaja a otro dominio.
 */
export function msalInterceptorConfigFactory(): MsalInterceptorConfiguration {
  return {
    interactionType: InteractionType.Redirect,
    strictMatching: true,
    protectedResourceMap: new Map<string, string[] | null>([
      // El orden importa: gana la primera coincidencia
      [`${environment.apiUrl}/public/*`, null],
      [`${environment.apiUrl}/*`, [environment.azure.apiScope]],
    ]),
  };
}
