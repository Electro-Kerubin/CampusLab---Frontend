import { TestBed } from '@angular/core/testing';
import { PaginatorComponent, pageButtons } from './paginator.component';

describe('PaginatorComponent', () => {
  it('pageButtons muestra primera, última y vecinas, con "…" en los huecos', () => {
    expect(pageButtons(1, 1)).toEqual([1]);
    expect(pageButtons(1, 3)).toEqual([1, 2, 3]);
    expect(pageButtons(5, 29)).toEqual([1, null, 4, 5, 6, null, 29]);
    expect(pageButtons(4, 6)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('muestra el rango visible y emite los cambios de página y tamaño', () => {
    const fixture = TestBed.createComponent(PaginatorComponent);
    fixture.componentRef.setInput('total', 0);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-range]')!.textContent).toBe('0 de 0');

    fixture.componentRef.setInput('total', 95);
    fixture.componentRef.setInput('page', 5);
    fixture.detectChanges();
    expect(root.querySelector('[data-range]')!.textContent).toBe('41–50 de 95');

    const pages: number[] = [];
    const sizes: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => pages.push(p));
    fixture.componentInstance.pageSizeChange.subscribe((n) => sizes.push(n));
    root.querySelector<HTMLButtonElement>('[aria-label="Página siguiente"]')!.click();
    root.querySelector<HTMLButtonElement>('[aria-label="Página anterior"]')!.click();
    root.querySelector<HTMLButtonElement>('[aria-label="Página 10"]')!.click();
    const select = root.querySelector('select')!;
    select.value = '50';
    select.dispatchEvent(new Event('change'));

    expect(pages).toEqual([6, 4, 10]);
    expect(sizes).toEqual([50]);
  });
});
