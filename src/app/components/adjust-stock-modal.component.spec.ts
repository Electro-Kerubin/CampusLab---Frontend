import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdjustStockModalComponent } from './adjust-stock-modal.component';
import { CatalogResource, StockAdjustRequest } from '../models';

describe('AdjustStockModalComponent', () => {
  let fixture: ComponentFixture<AdjustStockModalComponent>;
  let modal: AdjustStockModalComponent;
  let confirmed: StockAdjustRequest[];
  let closed: number;
  const root = () => fixture.nativeElement as HTMLElement;
  const input = () => root().querySelector<HTMLInputElement>('#adjust-stock-delta')!;
  const help = () => root().querySelector('[data-help]')!.textContent!.trim();
  const accept = () => root().querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const type = (value: string) => {
    input().value = value;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(AdjustStockModalComponent);
    modal = fixture.componentInstance;
    fixture.componentRef.setInput('resource', {
      id: 20, name: 'Guantes de nitrilo', resourceType: 'INSUMO', quantityAvailable: 8, quantityTotal: 10, unitOfMeasure: 'caja',
    } as CatalogResource);
    confirmed = [];
    closed = 0;
    modal.confirm.subscribe((r) => confirmed.push(r));
    modal.dismissed.subscribe(() => closed++);
    fixture.detectChanges();
  });

  it('muestra título, recurso, stock actual, el input y los botones Aceptar y Cancelar', () => {
    expect(root().querySelector('h2')!.textContent).toContain('Ajustar stock');
    expect(root().textContent).toContain('Guantes de nitrilo');
    expect(root().querySelector('[data-current]')!.textContent).toContain('8 de 10 caja');
    expect(input().getAttribute('inputmode')).toBe('numeric');
    expect(accept()).toBeDefined();
    expect(Array.from(root().querySelectorAll('button')).some((b) => b.textContent?.includes('Cancelar'))).toBeTrue();
  });

  const click = (selector: string) => {
    root().querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  const choose = (reason: string) => {
    const select = root().querySelector<HTMLSelectElement>('#adjust-stock-reason')!;
    select.value = reason;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  it('el input solo acepta números (también al pegar)', () => {
    for (const [typed, kept] of [['12', '12'], ['-3', '3'], ['abc', ''], ['1a2b', '12'], ['1.5', '15'], [' 7', '7']]) {
      type(typed);
      expect(input().value).withContext(typed).toBe(kept);
      expect(modal.value()).withContext(typed).toBe(kept);
    }
  });

  it('pide número y motivo, y muestra cómo quedará el stock', () => {
    expect(accept().disabled).toBeTrue();
    click('[data-mode=remove]');
    type('3');
    expect(help()).toContain('Quedará: 5 de 10 caja');
    expect(accept().disabled).toBeTrue();
    choose('Daño o pérdida');
    expect(accept().disabled).toBeFalse();
  });

  it('no deja quedar bajo 0 ni sobre el total, salvo que sean unidades nuevas', () => {
    type('0');
    expect(help()).toBe('Ingresa un número distinto de 0.');
    type('3');
    expect(help()).toContain('no puede superar la cantidad total (10)');
    expect(input().getAttribute('aria-invalid')).toBe('true');

    choose('Unidades nuevas');
    expect(help()).toContain('Quedará: 11 de 13 caja');
    expect(root().querySelector('[data-raises-total]')!.textContent).toContain('de 10 a 13');
    expect(accept().disabled).toBeFalse();

    click('[data-mode=remove]');
    type('9');
    expect(help()).toBe('No puedes restar más de lo disponible (8).');
  });

  it('la baja definitiva descuenta también del total', () => {
    click('[data-mode=remove]');
    type('3');
    choose('Daño o pérdida');
    expect(root().querySelector('[data-lowers-total]')).toBeNull();

    choose('Baja definitiva');
    expect(help()).toContain('Quedará: 5 de 7 caja');
    expect(root().querySelector('[data-lowers-total]')!.textContent).toContain('de 10 a 7');
    accept().click();
    expect(confirmed).toEqual([{ delta: -3, note: 'Baja definitiva', decreaseTotal: true }]);
  });

  it('las unidades nuevas suman al total aunque quepan en él', () => {
    type('1');
    choose('Unidades nuevas');
    accept().click();
    expect(confirmed).toEqual([{ delta: 1, note: 'Unidades nuevas', increaseTotal: true }]);
  });

  it('botones rápidos y "Reponer hasta el total"', () => {
    click('[data-quick="1"]');
    click('[data-quick="5"]');
    expect(input().value).toBe('6');
    click('[data-fill]');
    expect(input().value).toBe('2');
  });

  it('avisa si queda en el mínimo, y el conteo físico calcula la diferencia', () => {
    fixture.componentRef.setInput('resource', { ...modal.resource(), reorderThreshold: 4 });
    click('[data-mode=count]');
    type('8');
    expect(help()).toContain('no hay nada que ajustar');
    type('4');
    expect(root().querySelector('[data-low]')).not.toBeNull();
    accept().click();
    expect(confirmed).toEqual([{ delta: -4, note: 'Conteo físico' }]);
  });

  it('Aceptar (o Enter) emite el delta; Cancelar, la X o Esc cierran', () => {
    type('2');
    choose('Reposición');
    const note = root().querySelector<HTMLInputElement>('#adjust-stock-note')!;
    note.value = 'factura 12';
    note.dispatchEvent(new Event('input'));
    accept().click();
    root().querySelector('form')!.dispatchEvent(new Event('submit')); // Enter
    const sent = { delta: 2, note: 'Reposición · factura 12' };
    expect(confirmed).toEqual([sent, sent]);

    Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.includes('Cancelar'))!.click();
    root().querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(3);
  });

  it('mientras se guarda, Aceptar queda deshabilitado', () => {
    type('2');
    choose('Reposición');
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();
    expect(accept().disabled).toBeTrue();
    expect(accept().textContent).toContain('Guardando…');
  });
});
