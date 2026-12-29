/**
 * Reglas de alertas de un proyecto (SLA, obra sin OC, obra vencida, cierre pendiente).
 * Las usan el Tracker (Alertas SLA), el Dashboard (Por atender) y el menú, para que todos cuenten igual.
 */
export type TipoAlerta = 'rojo' | 'ambar' | 'azul' | 'verde';
export interface AlertaProyecto { texto: string; tipo: TipoAlerta; icono: string; }
export type Severidad = 'critico' | 'advertencia' | 'cierre' | 'ok';

export const ESTADOS_ACTIVOS = ['PENDIENTE', 'PENDIENTE_PRELIMINARES', 'EN_EJECUCIÓN', 'FINALIZADO_PARCIAL'];

const DIA = 1000 * 60 * 60 * 24;

export function diasDiferencia(inicial?: string | null, final?: string | null): number | null {
  if (!inicial || !final) return null;
  const f1 = new Date(inicial).setHours(0, 0, 0, 0);
  const f2 = new Date(final).setHours(0, 0, 0, 0);
  return Math.floor(Math.abs(f2 - f1) / DIA);
}

function diasDesdeHoy(fecha?: string | null): number | null {
  if (!fecha) return null;
  const f = new Date(fecha).setHours(0, 0, 0, 0);
  const hoy = new Date().setHours(0, 0, 0, 0);
  return Math.floor((hoy - f) / DIA);
}

export function alertasDeProyecto(p: any): AlertaProyecto[] {
  const alertas: AlertaProyecto[] = [];
  if (!ESTADOS_ACTIVOS.includes(p.estado)) return alertas;

  // 1. SLA respuesta al cliente
  if (!p.fechaRespuestaCliente) {
    alertas.push({ texto: 'Sin respuesta al cliente (SLA pendiente)', tipo: 'ambar', icono: 'ti-clock' });
  } else {
    const dias = diasDiferencia(p.fechaAsignacion, p.fechaRespuestaCliente);
    if (dias !== null && dias > 1)
      alertas.push({ texto: `SLA vencido — respuesta con ${dias} día(s) de retraso`, tipo: 'rojo', icono: 'ti-alert-circle' });
  }

  // 2. Inicio de obra sin OC
  if (p.fechaInicioActividades && (!p.numeroOC || !p.numeroOC.trim()))
    alertas.push({ texto: 'Inicio de obra registrado sin OC del cliente', tipo: 'rojo', icono: 'ti-file-x' });

  // 3. Ejecución vencida (fin de obra superado)
  if (p.estado === 'EN_EJECUCIÓN' && p.fechaFinalizacionActividades) {
    const dias = diasDesdeHoy(p.fechaFinalizacionActividades);
    if (dias !== null && dias > 0)
      alertas.push({ texto: `Fin de obra vencido hace ${dias} día(s)`, tipo: 'rojo', icono: 'ti-clock-exclamation' });
  }

  // 4. En ejecución sin fecha fin definida y más de 60 días desde inicio
  if (p.estado === 'EN_EJECUCIÓN' && p.fechaInicioActividades && !p.fechaFinalizacionActividades) {
    const dias = diasDesdeHoy(p.fechaInicioActividades);
    if (dias !== null && dias > 60)
      alertas.push({ texto: `En ejecución hace ${dias} días sin fecha de fin definida`, tipo: 'ambar', icono: 'ti-clock' });
  }

  // 5. Atascado en FINALIZADO_PARCIAL
  if (p.estado === 'FINALIZADO_PARCIAL') {
    const dias = diasDesdeHoy(p.fechaFinalizacionActividades);
    if (dias !== null && dias > 15)
      alertas.push({ texto: `Finalizado parcial hace ${dias} días — cierre admin pendiente`, tipo: 'azul', icono: 'ti-file-invoice' });
    if (!p.facturacionCompletada)
      alertas.push({ texto: 'Sin factura emitida al cliente', tipo: 'ambar', icono: 'ti-receipt' });
  }

  // 6. Sin alertas
  if (alertas.length === 0)
    alertas.push({ texto: 'Sin alertas activas', tipo: 'verde', icono: 'ti-circle-check' });

  return alertas;
}

export function severidadDe(alertas: AlertaProyecto[]): Severidad {
  if (alertas.some(a => a.tipo === 'rojo')) return 'critico';
  if (alertas.some(a => a.tipo === 'azul')) return 'cierre';
  if (alertas.some(a => a.tipo === 'ambar')) return 'advertencia';
  return 'ok';
}

/** Fin de obra superado y el proyecto sigue en ejecución. */
export function obraVencida(alertas: AlertaProyecto[]): boolean {
  return alertas.some(a => a.icono === 'ti-clock-exclamation');
}
