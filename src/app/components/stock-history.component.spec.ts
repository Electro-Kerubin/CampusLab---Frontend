import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StockHistoryComponent } from './stock-history.component';
import { DataService } from '../services/data.service';
import { StockMovement } from '../models';

describe('StockHistoryComponent', () => {
  function open(stockMovements: DataService['stockMovements']) {
    TestBed.configureTestingModule({ providers: [{ provide: DataService, useValue: { stockMovements } }] });
    const fixture = TestBed.createComponent(StockHistoryComponent);
    fixture.componentRef.setInput('resourceId', 20);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!;
  }

  it('lista cada movimiento con cantidad, motivo y autor', () => {
    const base = { referenceBookingId: null, occurredAt: '2026-12-13T10:30:00', note: null, performedBy: null };
    const text = open(() =>
      of([
        { ...base, id: 2, movementType: 'ENTRADA', quantity: 5, note: 'Compra', performedBy: 'Ana Admin' },
        { ...base, id: 1, movementType: 'RESERVA', quantity: -1, referenceBookingId: 7 },
      ] as StockMovement[])
    );
    for (const part of ['+5', 'Entrada · Compra', 'Ana Admin', '13-12-2026 10:30', '-1', 'Reserva · reserva #7', 'Sin autor registrado']) {
      expect(text).withContext(part).toContain(part);
    }
  });

  it('dice si no hay movimientos', () => {
    expect(open(() => of([]))).toContain('todavía no tiene movimientos');
  });

  it('un error no se muestra como historial vacío', () => {
    spyOn(console, 'error');
    expect(open(() => throwError(() => new Error('x')))).toContain('No se pudo cargar el historial');
  });
});
