import { Directive, ElementRef, Input, NgZone, OnChanges, OnDestroy, inject } from '@angular/core';

const entero = (v: number) => Math.round(v).toLocaleString('es-CO');

/**
 * Muestra un número subiendo desde cero hasta su valor: <p [contar]="total" [formato]="corto"></p>
 * Solo se anima el primer valor que llega; los cambios posteriores (filtros) se muestran de inmediato.
 * Sin animación si el equipo tiene activado "reducir movimiento" o la pestaña está en segundo plano.
 */
@Directive({ selector: '[contar]', standalone: true })
export class ContarDirective implements OnChanges, OnDestroy {
  @Input({ required: true }) contar = 0;
  @Input() formato: (v: number) => string = entero;

  private static readonly DURACION = 1000;
  private el: HTMLElement = inject(ElementRef).nativeElement;
  private zona = inject(NgZone);
  private cuadro = 0;
  private animado = false;

  ngOnChanges(): void {
    if (this.cuadro) return; // en curso: el siguiente cuadro ya apunta al valor nuevo
    const quieto = document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.animado || !this.contar || quieto) {
      this.escribir(1);
      this.animado ||= !!this.contar;
      return;
    }
    this.animado = true;
    this.escribir(0);
    // Fuera de Angular: no se revisa toda la pantalla en cada cuadro
    this.zona.runOutsideAngular(() => {
      let inicio = 0;
      const paso = (t: number) => {
        inicio ||= t;
        const p = Math.min((t - inicio) / ContarDirective.DURACION, 1);
        this.escribir(1 - (1 - p) ** 3); // rápido al inicio, suave al llegar
        this.cuadro = p < 1 ? requestAnimationFrame(paso) : 0;
      };
      this.cuadro = requestAnimationFrame(paso);
    });
  }

  ngOnDestroy(): void { cancelAnimationFrame(this.cuadro); }

  private escribir(avance: number): void {
    this.el.textContent = this.formato((this.contar || 0) * avance);
  }
}
