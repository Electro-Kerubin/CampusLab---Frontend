import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../services/toast.service';
import { Booking } from '../models';
import { scanUrl } from '../shared/booking-qr';

/** QR de una reserva para que el técnico lo escanee al entregar o recibir. */
@Component({
  selector: 'app-qr-modal',
  standalone: true,
  imports: [LucideAngularModule],
  host: { '(document:keydown.escape)': 'dismissed.emit()' },
  template: `
    <div class="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5 text-center" role="dialog" aria-modal="true" aria-labelledby="qr-title">
        <div class="flex items-center justify-between mb-3">
          <h2 id="qr-title" class="font-bold text-gray-900">Reserva #{{ booking().id }}</h2>
          <button type="button" (click)="dismissed.emit()" aria-label="Cerrar" class="text-gray-400 hover:text-gray-600 p-1 rounded-lg">
            <lucide-icon [img]="X" size="18" />
          </button>
        </div>
        @if (image(); as src) {
          <img [src]="src" [alt]="'Código QR de la reserva ' + booking().id" width="240" height="240" class="mx-auto" />
        } @else {
          <div class="h-[240px] flex items-center justify-center text-xs text-gray-400">Generando código…</div>
        }
        <p class="text-sm font-medium text-gray-800 mt-2 break-words">{{ booking().resourceNombre || 'Recurso #' + booking().resourceId }}</p>
        <p class="text-xs text-gray-500 mt-1">Muéstralo al técnico del laboratorio.</p>
      </div>
    </div>
  `,
})
export class QrModalComponent implements OnInit {
  private toast = inject(ToastService);

  readonly booking = input.required<Booking>();
  readonly dismissed = output<void>();
  readonly image = signal<string | null>(null);
  readonly X = X;

  async ngOnInit(): Promise<void> {
    try {
      const QRCode = await import('qrcode');
      const toDataURL = QRCode.toDataURL ?? QRCode.default.toDataURL;
      this.image.set(await toDataURL(scanUrl(this.booking().id, location.origin), { width: 480, margin: 1 }));
    } catch (err) {
      console.error('Error al generar el QR:', err);
      this.toast.error('No se pudo generar el código QR.');
    }
  }
}
