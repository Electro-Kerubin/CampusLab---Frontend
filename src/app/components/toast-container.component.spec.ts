import { TestBed } from '@angular/core/testing';
import { ToastContainerComponent } from './toast-container.component';
import { ToastService } from '../services/toast.service';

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
});
