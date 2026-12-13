import { Injectable, signal } from '@angular/core';
import type { LucideIconData } from 'lucide-angular';

export type ToastType = 'error' | 'success' | 'info' | 'warning';

export interface ToastOptions {
  /** Ícono propio (si no, el del tipo: check, alerta, info). */
  icon?: LucideIconData;
  /** Clase de color del ícono propio, p. ej. 'text-sky-500'. */
  iconColor?: string;
  /** Milisegundos visible; 0 = hasta que se cierre a mano. */
  durationMs?: number;
}

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
  icon?: LucideIconData;
  iconColor?: string;
}

const DEFAULT_DURATION: Record<ToastType, number> = { error: 6000, success: 4000, info: 5000, warning: 5000 };

/**
 * Avisos breves (toasts) para toda la aplicación. Los muestra ToastContainerComponent, que vive en el
 * componente raíz: así se ven por encima de cualquier página o modal.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private nextId = 1;

  /** options puede ser la duración en ms (forma corta) o un objeto con ícono, color y duración. */
  show(message: string, type: ToastType = 'info', options: ToastOptions | number = {}): number {
    const opts = typeof options === 'number' ? { durationMs: options } : options;
    const durationMs = opts.durationMs ?? DEFAULT_DURATION[type];
    const id = this.nextId++;
    this.toasts.update((list) => [...list, { id, type, message, icon: opts.icon, iconColor: opts.iconColor }]);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
    return id;
  }

  error(message: string, options?: ToastOptions | number): number {
    return this.show(message, 'error', options);
  }

  success(message: string, options?: ToastOptions | number): number {
    return this.show(message, 'success', options);
  }

  warning(message: string, options?: ToastOptions | number): number {
    return this.show(message, 'warning', options);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
