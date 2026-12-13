import { TestBed } from '@angular/core/testing';
import { ToastContainerComponent } from './toast-container.component';
import { ToastService } from '../services/toast.service';
import { CirclePlay } from 'lucide-angular';

describe('ToastContainerComponent', () => {
  it('cada toast muestra un ícono según su tipo y se puede cerrar', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const toasts = TestBed.inject(ToastService);
    toasts.success('Laboratorio creado');
    toasts.error('No se pudo crear');
    toasts.show('Aviso', 'info');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[role="alert"]'));
    expect(items.map((el) => el.dataset['type'])).toEqual(['success', 'error', 'info']);
    // Ícono del tipo + ícono de cerrar, ambos dibujados como SVG
    items.forEach((el) => expect(el.querySelectorAll('svg').length).toBe(2));
    expect(items[0].querySelector('[data-toast-icon]')!.classList).toContain('text-green-600');
    expect(items[1].querySelector('[data-toast-icon]')!.classList).toContain('text-red-500');

    items[0].querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('[role="alert"]').length).toBe(2);
  });

  it('un toast puede traer su propio ícono y color, y existe el tipo "warning" (ámbar)', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const toasts = TestBed.inject(ToastService);
    toasts.success('Reserva en uso', { icon: CirclePlay, iconColor: 'text-sky-500' });
    toasts.warning('Reserva cancelada');
    toasts.success('Solo color, sin ícono propio', { iconColor: 'text-sky-500' });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[role="alert"]'));
    const icon = (i: number) => items[i].querySelector('[data-toast-icon]')!;
    expect(icon(0).classList).toContain('text-sky-500');
    // Se dibuja CirclePlay (círculo + triángulo de "play"), no el check por defecto de success
    expect(icon(0).querySelector('svg circle')).not.toBeNull();
    expect(icon(0).querySelector('svg path')!.getAttribute('d')).toContain('M9 9.003');
    expect(items[1].dataset['type']).toBe('warning');
    expect(items[1].classList).toContain('bg-amber-50');
    expect(icon(2).classList).toContain('text-green-600'); // sin ícono propio se ignora el color propio
  });

  it('la duración por defecto depende del tipo y se puede pasar como número', () => {
    jasmine.clock().install();
    try {
      const toasts = TestBed.inject(ToastService);
      toasts.success('ok');
      toasts.error('mal', 1000);
      jasmine.clock().tick(1001);
      expect(toasts.toasts().map((t) => t.message)).toEqual(['ok']);
      jasmine.clock().tick(3000);
      expect(toasts.toasts()).toEqual([]);
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
