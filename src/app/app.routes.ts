import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { guestGuard, landingRedirect } from './guards/landing';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/login-page.component').then((m) => m.LoginPageComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./components/layout.component').then((m) => m.LayoutComponent),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: landingRedirect,
      },
      {
        path: 'dashboard',
        canActivate: [roleGuard('dashboard')],
        loadComponent: () =>
          import('./pages/dashboard-page.component').then(
            (m) => m.DashboardPageComponent
          ),
      },
      {
        path: 'bookings',
        canActivate: [roleGuard('bookings')],
        loadComponent: () =>
          import('./pages/bookings-page.component').then(
            (m) => m.BookingsPageComponent
          ),
      },
      {
        path: 'calendar',
        canActivate: [roleGuard('calendar')],
        loadComponent: () =>
          import('./pages/calendar-page.component').then((m) => m.CalendarPageComponent),
      },
      {
        path: 'scan',
        canActivate: [roleGuard('scan')],
        loadComponent: () =>
          import('./pages/scan-page.component').then((m) => m.ScanPageComponent),
      },
      {
        path: 'scan/:id',
        canActivate: [roleGuard('scan')],
        loadComponent: () =>
          import('./pages/scan-result-page.component').then((m) => m.ScanResultPageComponent),
      },
      {
        path: 'catalog',
        canActivate: [roleGuard('catalog')],
        loadComponent: () =>
          import('./pages/catalog-page.component').then(
            (m) => m.CatalogPageComponent
          ),
      },
      {
        path: 'reports',
        canActivate: [roleGuard('reports')],
        loadComponent: () =>
          import('./pages/reports-page.component').then(
            (m) => m.ReportsPageComponent
          ),
      },
      {
        path: 'audit',
        canActivate: [roleGuard('audit')],
        loadComponent: () =>
          import('./pages/audit-page.component').then(
            (m) => m.AuditPageComponent
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
