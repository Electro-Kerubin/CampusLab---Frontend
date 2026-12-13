import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { SCREEN_ROLES } from '../services/permissions';
import { PageId } from '../models';
import {
  LucideAngularModule,
  ChevronDown,
  FlaskConical,
  Menu,
  X,
} from 'lucide-angular';

interface NavItem {
  id: PageId;
  label: string;
  path: string;
}

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideAngularModule,
  ],
  template: `
    <div class="h-screen flex flex-col bg-[#f4f5f7]">
      <header class="bg-[#1a1d2e] flex items-center px-4 h-14 gap-4 shrink-0 z-20 shadow-lg">
        <!-- En celular las secciones se abren desde este botón -->
        <button
          type="button"
          data-menu
          class="md:hidden -mx-2 p-2 rounded-md text-gray-300 hover:bg-[#2d3045]"
          [attr.aria-label]="navOpen ? 'Cerrar menú' : 'Abrir menú'"
          [attr.aria-expanded]="navOpen"
          (click)="navOpen = !navOpen"
        >
          <lucide-icon [img]="navOpen ? X : Menu" size="20" />
        </button>

        <a routerLink="/dashboard" class="flex items-center gap-2 text-white font-bold text-lg select-none cursor-pointer">
          <div class="w-8 h-8 rounded-md bg-[#5cb85c] flex items-center justify-center">
            <lucide-icon [img]="FlaskConical" size="18" class="text-white" />
          </div>
          <span class="font-semibold tracking-tight">CampusLab</span>
        </a>

        <div class="flex-1"></div>

        <div class="flex items-center gap-3">
          <div class="relative" [class]="menuOpen ? 'z-30' : ''">
            <button
              (click)="toggleMenu()"
              class="flex items-center gap-2 hover:bg-[#2d3045] rounded-md px-2 py-1 transition-colors"
            >
              <div class="w-7 h-7 rounded-full bg-[#5cb85c] flex items-center justify-center text-white text-xs font-bold">
                {{ user()?.avatar }}
              </div>
              <div class="text-left hidden sm:block">
                <div class="text-white text-xs font-medium leading-tight">{{ user()?.name }}</div>
                <div class="text-[10px] text-[#5cb85c] font-semibold uppercase tracking-wide">{{ user()?.role }}</div>
              </div>
              <lucide-icon [img]="ChevronDown" size="12" class="text-gray-400" />
            </button>

            @if (menuOpen) {
              <div class="absolute right-0 mt-1 w-56 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-40">
                <div class="px-4 py-2 border-b border-gray-100">
                  <div class="text-sm font-semibold text-gray-800">{{ user()?.name }}</div>
                  <div class="text-xs text-gray-500">{{ user()?.email }}</div>
                </div>
                <button
                  (click)="logout()"
                  class="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cerrar sesión
                </button>
              </div>
            }
          </div>
        </div>
      </header>

      <nav class="bg-[#212330] border-b border-[#2d3045] shrink-0 z-10 md:block" [class.hidden]="!navOpen">
        <div class="flex flex-col md:flex-row md:items-stretch px-2 sm:px-4 py-1 md:py-0 md:h-11 gap-1 md:overflow-x-auto">
          @for (item of visibleNavItems(); track item.id) {
            <a
              [routerLink]="item.path"
              routerLinkActive="nav-item-active"
              (click)="navOpen = false"
              class="nav-item px-4 py-3 md:py-2 text-sm font-medium whitespace-nowrap rounded-none border-b-2 border-transparent text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.06)] transition-all"
            >
              {{ item.label }}
            </a>
          }
        </div>
      </nav>

      <main class="flex-1 overflow-auto">
        <router-outlet />
      </main>
    </div>
  `,
})
export class LayoutComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly FlaskConical = FlaskConical;
  readonly ChevronDown = ChevronDown;
  readonly Menu = Menu;
  readonly X = X;

  user = this.auth.currentUser;
  menuOpen = false;
  navOpen = false;

  navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', path: '/dashboard' },
    { id: 'bookings', label: 'Reservas', path: '/bookings' },
    { id: 'calendar', label: 'Calendario', path: '/calendar' },
    { id: 'scan', label: 'Escanear QR', path: '/scan' },
    { id: 'catalog', label: 'Catálogo de Recursos', path: '/catalog' },
    { id: 'reports', label: 'Reportería', path: '/reports' },
    { id: 'audit', label: 'Auditoría', path: '/audit' },
  ];

  readonly visibleNavItems = computed(() => this.navItems.filter((item) => this.canSee(item.id)));

  private canSee(page: PageId): boolean {
    return this.auth.hasAnyRole(...SCREEN_ROLES[page]);
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  async logout(): Promise<void> {
    this.menuOpen = false;
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }
}
