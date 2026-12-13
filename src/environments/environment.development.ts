export const environment = {
  production: false,
  // Desarrollo local: directo al BFF de tu PC. Para probar contra el API Gateway usa
  // 'https://apim-campuslab-15444.azure-api.net/campuslab/v1/api' (el build de producción ya usa el APIM).
  apiUrl: 'http://localhost:8080/api',
  azure: {
    clientId: '34af23ca-2be7-4f00-93bb-a6e711c38dba',
    tenantId: '7da49cdc-96c1-4342-bf8b-54142c0c27d8',
    authority: 'https://login.microsoftonline.com/7da49cdc-96c1-4342-bf8b-54142c0c27d8',
    redirectUri: 'http://localhost:4200',
    // Scope expuesto por la App Registration: pide un access token para la API
    apiScope: 'api://34af23ca-2be7-4f00-93bb-a6e711c38dba/access_as_user'
  }
};
