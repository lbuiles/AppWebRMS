import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { alertasDeProyecto, severidadDe } from '../../../../core/utils/alertas-proyecto';
import { ETAPAS_PROYECTO, pesosCortos } from '../../../../core/utils/estado-proyecto';

/**
 * Tablero del Tracker: una columna por etapa, con cuántos proyectos y cuánto valor hay en cada una.
 * Es solo para ver y abrir: la etapa cambia al cumplir los pasos del proyecto, no arrastrando.
 * En celular se ve una etapa a la vez y se elige con los botones de arriba.
 */
@Component({
  selector: 'app-tablero-etapas',
  standalone: true,
  imports: [DatePipe, NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './tablero-etapas.html'
})
export class TableroEtapasComponent {
  readonly proyectos = input.required<any[]>();
  /** Muestra valores (mismo permiso que las columnas de dinero de la lista). */
  readonly montos = input(false);
  /** Filtro de estado del Tracker: con uno elegido solo se muestra esa columna. */
  readonly estado = input('todos');
  readonly abrir = output<any>();

  readonly corto = pesosCortos;
  private elegida = signal('');

  readonly columnas = computed(() => ETAPAS_PROYECTO
    .map(e => {
      const items = this.proyectos().filter(p => e.estados.includes(p.estado)).map(p => {
        const alertas = alertasDeProyecto(p), severidad = severidadDe(alertas);
        const tipo = { critico: 'rojo', cierre: 'azul', advertencia: 'ambar', ok: '' }[severidad];
        return {
          p, severidad, alerta: alertas.find(a => a.tipo === tipo)?.texto ?? '',
          pct: p.valorOC > 0 ? Math.min(Math.round((p.valorFacturado || 0) / p.valorOC * 100), 100) : 0
        };
      });
      return { ...e, items, valor: items.reduce((s, i) => s + (i.p.valorOC || 0), 0) };
    })
    .filter(e => this.estado() === 'todos' ? e.siempre || e.items.length : e.estados.includes(this.estado())));

  /** Etapa visible en celular: la elegida o, si no hay, la primera con proyectos. */
  readonly visible = computed(() => {
    const c = this.columnas();
    return (c.find(e => e.id === this.elegida()) ?? c.find(e => e.items.length) ?? c[0])?.id;
  });
  elegir(id: string) { this.elegida.set(id); }

  iniciales(nombre?: string): string {
    return (nombre || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  }
}
