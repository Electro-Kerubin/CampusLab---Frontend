import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule, Camera, QrCode } from 'lucide-angular';
import { parseScanText } from '../shared/booking-qr';

export interface ScannerControls {
  stop(): void;
}

/** Escáner de QR con la cámara; también permite escribir el número de reserva. */
@Component({
  selector: 'app-scan-page',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  template: `
    <div class="p-4 sm:p-8 max-w-md mx-auto space-y-4">
      <h1 class="text-xl font-bold text-gray-900 flex items-center gap-2">
        <lucide-icon [img]="QrCode" size="20" /> Escanear reserva
      </h1>

      <div class="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-3">
        <video #video class="w-full aspect-square rounded-lg bg-gray-900 object-cover" [class.hidden]="!scanning()" muted playsinline></video>
        @if (scanning()) {
          <p class="text-xs text-gray-500 text-center">Apunta la cámara al código QR de la reserva.</p>
          <button type="button" (click)="stopCamera()" class="w-full border border-gray-200 rounded-lg py-2 text-sm text-gray-600 hover:bg-gray-50">Detener cámara</button>
        } @else {
          <button type="button" (click)="startCamera()" [disabled]="starting()" class="w-full flex items-center justify-center gap-2 bg-[#5cb85c] hover:bg-[#449d44] disabled:opacity-60 text-white rounded-lg py-2 text-sm font-semibold">
            <lucide-icon [img]="Camera" size="16" /> {{ starting() ? 'Abriendo cámara…' : 'Activar cámara' }}
          </button>
        }
        @if (cameraError()) {
          <p class="text-xs text-red-600" role="alert">{{ cameraError() }}</p>
        }
      </div>

      <form class="bg-white border border-gray-200 rounded-xl p-4 shadow-sm" (ngSubmit)="openManual()">
        <label for="booking-number" class="block text-xs font-semibold text-gray-600 mb-1.5">O escribe el número de reserva</label>
        <div class="flex gap-2">
          <input id="booking-number" name="number" [(ngModel)]="manual" inputmode="numeric" placeholder="Ej: 381" class="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#5cb85c]" />
          <button type="submit" class="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Buscar</button>
        </div>
        @if (manualError()) {
          <p class="text-xs text-red-600 mt-1" role="alert">{{ manualError() }}</p>
        }
      </form>
    </div>
  `,
})
export class ScanPageComponent {
  private router = inject(Router);
  private video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private controls: ScannerControls | null = null;
  private destroyed = false;

  readonly Camera = Camera;
  readonly QrCode = QrCode;
  readonly scanning = signal(false);
  readonly starting = signal(false);
  readonly cameraError = signal<string | null>(null);
  readonly manualError = signal<string | null>(null);
  manual = '';

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.stopCamera();
    });
  }

  async startCamera(): Promise<void> {
    if (this.starting() || this.scanning()) return;
    this.cameraError.set(null);
    this.starting.set(true);
    try {
      const controls = await this.openScanner(this.video().nativeElement, (text) => this.onScan(text));
      if (this.destroyed) {
        controls.stop(); // se salió de la pantalla mientras se abría la cámara
        return;
      }
      this.controls = controls;
      this.scanning.set(true);
    } catch (err) {
      console.error('No se pudo abrir la cámara:', err);
      this.cameraError.set(
        (err as Error)?.name === 'NotAllowedError'
          ? 'No diste permiso para usar la cámara. Actívalo en el navegador o escribe el número.'
          : 'No se pudo abrir la cámara. Requiere una cámara conectada y HTTPS (o localhost). Puedes escribir el número.'
      );
    } finally {
      this.starting.set(false);
    }
  }

  /** Separado para poder simular la cámara en las pruebas; la librería se carga solo al usarla. */
  async openScanner(video: HTMLVideoElement, onText: (text: string) => void): Promise<ScannerControls> {
    const { BrowserQRCodeReader } = await import('@zxing/browser');
    return new BrowserQRCodeReader().decodeFromConstraints(
      { video: { facingMode: 'environment' } },
      video,
      (result) => {
        if (result) onText(result.getText());
      }
    );
  }

  stopCamera(): void {
    this.controls?.stop();
    this.controls = null;
    this.scanning.set(false);
  }

  onScan(text: string): void {
    const id = parseScanText(text);
    if (id === null) {
      this.cameraError.set('Ese código no es de una reserva de CampusLab.');
      return;
    }
    this.stopCamera();
    this.router.navigate(['/scan', id]);
  }

  openManual(): void {
    const id = parseScanText(this.manual);
    this.manualError.set(id === null ? 'Escribe un número de reserva válido.' : null);
    if (id !== null) this.router.navigate(['/scan', id]);
  }
}
