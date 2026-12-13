import { Component, inject } from '@angular/core';
import { CircleAlert, CircleCheck, Info, LucideAngularModule, LucideIconData, TriangleAlert, X } from 'lucide-angular';
import { Toast, ToastService, ToastType } from '../services/toast.service';

const STYLES: Record<ToastType, { box: string; icon: LucideIconData; iconColor: string }> = {
  error: { box: 'bg-red-50 border-red-200 text-red-700', icon: CircleAlert, iconColor: 'text-red-500' },
  success: { box: 'bg-green-50 border-green-200 text-green-700', icon: CircleCheck, iconColor: 'text-green-600' },
  info: { box: 'bg-blue-50 border-blue-200 text-blue-700', icon: Info, iconColor: 'text-blue-500' },
  warning: { box: 'bg-amber-50 border-amber-200 text-amber-800', icon: TriangleAlert, iconColor: 'text-amber-500' },
};

/** Pila de toasts arriba a la derecha, por encima de los modales (z-[60]). */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    <div class="fixed top-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none" aria-live="assertive">
      @for (t of toastService.toasts(); track t.id) {
        <div
          role="alert"
          class="pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg"
          [class]="styles[t.type].box"
          [attr.data-type]="t.type"
        >
          <span class="shrink-0 mt-px" [class]="iconColor(t)" aria-hidden="true" data-toast-icon>
            <lucide-icon [img]="t.icon ?? styles[t.type].icon" size="18" />
          </span>
          <p class="flex-1">{{ t.message }}</p>
          <button type="button" (click)="toastService.dismiss(t.id)" aria-label="Cerrar aviso" class="opacity-60 hover:opacity-100">
            <lucide-icon [img]="X" size="14" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
  readonly X = X;
  readonly styles = STYLES;

  /** El color propio del toast solo aplica si también trae su propio ícono. */
  iconColor(t: Toast): string {
    return (t.icon && t.iconColor) || this.styles[t.type].iconColor;
  }
}
