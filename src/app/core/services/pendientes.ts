import { Injectable, inject, signal, computed } from '@angular/core';
import { Apollo, gql } from 'apollo-angular';
import { AuthService } from '../auth/auth.service';
import { TareaService, Tarea } from './tarea';
import { esDelEquipo } from '../utils/equipo-proyecto';
import { alertasDeProyecto, severidadDe } from '../utils/alertas-proyecto';

const GET_PENDIENTES = gql`
  query PendientesMenu {
    proyectos(where: { archivado: { neq: true } }) {
      id estado numeroOC valorOC valorFacturado facturacionCompletada
      fechaAsignacion fechaRespuestaCliente fechaInicioActividades fechaFinalizacionActividades
      director { id }
      responsable { id }
    }
  }
`;

/** Contadores del menú: proyectos críticos, tareas para hoy y porcentaje del PO facturado. */
@Injectable({ providedIn: 'root' })
export class PendientesService {
  private apollo = inject(Apollo);
  private auth = inject(AuthService);
  private tareaService = inject(TareaService);

  private static readonly VIGENCIA = 5 * 60_000;
  private ultimaCarga = 0;

  private proyectos = signal<any[] | null>(null);
  private tareas = signal<Tarea[]>([]);

  readonly criticos = computed(() =>
    (this.proyectos() ?? []).filter(p => severidadDe(alertasDeProyecto(p)) === 'critico').length);

  /** Mis tareas abiertas que vencen hoy o ya vencieron. */
  readonly tareasHoy = computed(() => this.tareas().filter(t => PendientesService.venceHoyOAntes(t)).length);

  /** Porcentaje del valor PO ya facturado; null si aún no hay datos. */
  readonly avancePO = computed(() => {
    const ps = this.proyectos();
    const po = (ps ?? []).reduce((s, p) => s + (p.valorOC || 0), 0);
    return po > 0 ? (ps!.reduce((s, p) => s + (p.valorFacturado || 0), 0) / po) * 100 : null;
  });

  static venceHoyOAntes(t: Tarea): boolean {
    if (!t.fechaPresupuestoFin || t.estado?.esEstadoFinal) return false;
    // Se compara el día escrito ("2026-12-22...") para no correrlo por la zona horaria
    const h = new Date();
    const hoy = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
    return t.fechaPresupuestoFin.slice(0, 10) <= hoy;
  }

  /** Consulta como máximo cada 5 minutos. Si falla, el menú queda sin contadores. */
  actualizar(): void {
    const usuario = this.auth.usuarioActual();
    if (!usuario || Date.now() - this.ultimaCarga < PendientesService.VIGENCIA) return;
    this.ultimaCarga = Date.now();

    if (this.auth.hasPermission('proyectos.leer')) {
      this.apollo.query<any>({ query: GET_PENDIENTES, fetchPolicy: 'no-cache' }).subscribe({
        next: r => {
          const todos: any[] = r.data?.proyectos ?? [];
          // Igual que el dashboard: sin 'proyectos.gerente' solo cuentan los propios
          this.proyectos.set(this.auth.hasPermission('proyectos.gerente') ? todos : todos.filter(p => esDelEquipo(p, usuario.id)));
        },
        error: () => {}
      });
    }
    if (this.auth.hasPermission('tareas.ver')) {
      this.tareaService.getMisTareas().subscribe({ next: t => this.tareas.set(t ?? []), error: () => {} });
    }
  }

  /** Al cerrar sesión: el siguiente usuario no debe ver los contadores del anterior. */
  limpiar(): void {
    this.ultimaCarga = 0;
    this.proyectos.set(null);
    this.tareas.set([]);
  }
}
