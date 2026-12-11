import { Injectable, signal } from '@angular/core';

export type ToastType = 'error' | 'success' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
}

/**
 * Avisos breves (toasts) para toda la aplicación. Los muestra ToastContainerComponent, que vive en el
 * componente raíz: así se ven por encima de cualquier página o modal.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private nextId = 1;

  show(message: string, type: ToastType = 'info', durationMs = 5000): number {
    const id = this.nextId++;
    this.toasts.update((list) => [...list, { id, type, message }]);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
    return id;
  }

  error(message: string, durationMs = 6000): number {
    return this.show(message, 'error', durationMs);
  }

  success(message: string, durationMs = 4000): number {
    return this.show(message, 'success', durationMs);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
