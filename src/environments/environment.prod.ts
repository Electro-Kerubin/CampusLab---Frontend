// Entorno de PRODUCCIÓN (imagen Docker en AWS). Reemplaza a environment.ts en `ng build` (configuración production).
export const environment = {
  production: true,
  // API Gateway (Azure APIM) delante del BFF
  apiUrl: 'https://apim-campuslab-15444.azure-api.net/campuslab/v1/api',
  azure: {
    clientId: '34af23ca-2be7-4f00-93bb-a6e711c38dba',
    tenantId: '7da49cdc-96c1-4342-bf8b-54142c0c27d8',
    authority: 'https://login.microsoftonline.com/7da49cdc-96c1-4342-bf8b-54142c0c27d8',
    // El origen desde el que se sirve la app (https://<IP o dominio>): no hay que recompilar si cambia la IP o el dominio.
    // Debe estar registrado como Redirect URI (SPA) en la App Registration de Entra ID.
    redirectUri: window.location.origin,
    // Scope expuesto por la App Registration: pide un access token para la API
    apiScope: 'api://34af23ca-2be7-4f00-93bb-a6e711c38dba/access_as_user'
  }
};
