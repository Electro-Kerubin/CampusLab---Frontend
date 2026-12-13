import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, Clock, PackageOpen, CircleCheck } from 'lucide-angular';
import { AuthService } from '../services/auth.service';
import { DataService } from '../services/data.service';
import { Booking } from '../models';
import { resourceLabel } from '../shared/text-search';
import { elapsed, lowStock, overdueReturns } from '../shared/dashboard-alerts';

const MAX_ITEMS = 5;

/** Lo que el técnico tiene que atender: devoluciones atrasadas e insumos por reponer. */
@Component({
  selector: 'app-dashboard-alerts',
  standalone: true,
  imports: [RouterLink, LucideAngularModule],
  template: `
    @if (visible()) {
      @if (!overdue().length && !supplies().length) {
        <div class="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800" data-alerts="none">
          <lucide-icon [img]="CircleCheck" size="16" />
          Sin alertas: no hay devoluciones atrasadas ni insumos por reponer.
        </div>
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          @if (overdue().length) {
            <section class="rounded-xl border border-red-200 bg-white p-4 shadow-sm" data-alerts="overdue">
              <h2 class="flex items-center gap-2 text-sm font-semibold text-red-700 mb-2">
                <lucide-icon [img]="Clock" size="16" /> Devoluciones atrasadas ({{ overdue().length }})
              </h2>
              <ul class="divide-y divide-gray-100" [class]="allOverdue() ? 'max-h-72 overflow-y-auto' : ''">
                @for (b of allOverdue() ? overdue() : overdue().slice(0, max); track b.id) {
                  <li>
                    <a routerLink="/bookings" [queryParams]="{ q: '#' + b.id }" class="flex items-center justify-between gap-3 py-2 text-xs hover:bg-gray-50">
                      <span class="min-w-0 truncate text-gray-700"><strong>#{{ b.id }}</strong> {{ name(b) }} · {{ b.studentName ? b.studentName + ' (' + b.studentEmail + ')' : b.studentEmail }}</span>
                      <span class="shrink-0 font-semibold text-red-600">{{ since(b) }}</span>
                    </a>
                  </li>
                }
              </ul>
              @if (overdue().length > max) {
                <button type="button" (click)="allOverdue.set(!allOverdue())" [attr.aria-expanded]="allOverdue()" data-more="overdue" class="mt-1 text-xs font-semibold text-red-700 hover:underline">
                  {{ allOverdue() ? 'Ver menos' : 'Ver los ' + (overdue().length - max) + ' más' }}
                </button>
              }
            </section>
          }
          @if (supplies().length) {
            <section class="rounded-xl border border-amber-200 bg-white p-4 shadow-sm" data-alerts="stock">
              <h2 class="flex items-center gap-2 text-sm font-semibold text-amber-700 mb-2">
                <lucide-icon [img]="PackageOpen" size="16" /> Insumos por reponer ({{ supplies().length }})
              </h2>
              <ul class="divide-y divide-gray-100" [class]="allSupplies() ? 'max-h-72 overflow-y-auto' : ''">
                @for (r of allSupplies() ? supplies() : supplies().slice(0, max); track r.id) {
                  <li>
                    <a routerLink="/catalog" [queryParams]="{ tab: 'supplies', q: label(r) }" class="flex items-center justify-between gap-3 py-2 text-xs hover:bg-gray-50">
                      <span class="min-w-0 truncate text-gray-700">{{ r.name }} · {{ r.labName }}</span>
                      <span class="shrink-0 font-semibold text-amber-700">quedan {{ r.quantityAvailable }} (mínimo {{ r.reorderThreshold }})</span>
                    </a>
                  </li>
                }
              </ul>
              @if (supplies().length > max) {
                <button type="button" (click)="allSupplies.set(!allSupplies())" [attr.aria-expanded]="allSupplies()" data-more="stock" class="mt-1 text-xs font-semibold text-amber-700 hover:underline">
                  {{ allSupplies() ? 'Ver menos' : 'Ver los ' + (supplies().length - max) + ' más' }}
                </button>
              }
            </section>
          }
        </div>
      }
    }
  `,
})
export class DashboardAlertsComponent {
  private data = inject(DataService);
  private auth = inject(AuthService);

  readonly Clock = Clock;
  readonly PackageOpen = PackageOpen;
  readonly CircleCheck = CircleCheck;
  readonly max = MAX_ITEMS;

  readonly label = resourceLabel;
  readonly allOverdue = signal(false);
  readonly allSupplies = signal(false);
  readonly now = signal(new Date());
  readonly visible = computed(() => this.auth.hasAnyRole('TECNICO', 'ADMIN'));
  readonly overdue = computed(() => overdueReturns(this.data.bookings(), this.now()));
  readonly supplies = computed(() => lowStock(this.data.resources()));

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  name(b: Booking): string {
    return b.resourceNombre || `Recurso #${b.resourceId}`;
  }

  since(b: Booking): string {
    return elapsed(b.endTime, this.now());
  }
}
