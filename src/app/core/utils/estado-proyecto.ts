/**
 * Etiqueta de estado de un proyecto del Tracker, con los mismos colores de la tabla
 * "Desglose de proyectos". Los estilos están en styles.scss (.chip-estado y .estado-*).
 */
export function claseEstadoProyecto(estado: string | null | undefined): string {
  switch ((estado ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()) {
    case 'PENDIENTE':              return 'chip-estado estado-pendiente';
    case 'PENDIENTE_PRELIMINARES': return 'chip-estado estado-preliminares';
    case 'EN_EJECUCION':           return 'chip-estado estado-ejecucion';
    case 'FINALIZADO_PARCIAL':     return 'chip-estado estado-parcial';
    case 'FINALIZADO_TOTAL':       return 'chip-estado estado-total';
    case 'CANCELADO':
    case 'INCUMPLIMIENTO':         return 'chip-estado estado-incumplimiento';
    default:                       return 'chip-estado';
  }
}

/** Etapas del portafolio en orden, con el color que las identifica en el dashboard y en el tablero del Tracker. */
export const ETAPAS_PROYECTO = [
  { id: 'PENDIENTE', nombre: 'Pendiente', estados: ['PENDIENTE'], color: '#e0a526', siempre: true },
  { id: 'PENDIENTE_PRELIMINARES', nombre: 'Preliminares', estados: ['PENDIENTE_PRELIMINARES'], color: '#f0c56b', siempre: true },
  { id: 'EN_EJECUCIÓN', nombre: 'En ejecución', estados: ['EN_EJECUCIÓN'], color: '#1e3a8a', siempre: true },
  { id: 'FINALIZADO_PARCIAL', nombre: 'Finalizado parcial', estados: ['FINALIZADO_PARCIAL'], color: '#7d9be8', siempre: true },
  { id: 'FINALIZADO_TOTAL', nombre: 'Finalizado total', estados: ['FINALIZADO_TOTAL'], color: '#0f9f7a', siempre: false },
  { id: 'Cancelado', nombre: 'Cancelado', estados: ['Cancelado', 'Incumplimiento'], color: '#dc2626', siempre: false }
];

/** Montos cortos: "$1.284 M"; por debajo de un millón, el valor completo. */
export function pesosCortos(v: number | null | undefined): string {
  const m = (v || 0) / 1_000_000;
  if (Math.abs(m) < 1) return '$ ' + Math.round(v || 0).toLocaleString('es-CO');
  return '$' + m.toLocaleString('es-CO', { maximumFractionDigits: Math.abs(m) >= 100 ? 0 : 1 }) + ' M';
}

/** Lo que falta por facturar del PO (nunca negativo). */
export function porFacturar(p: any): number {
  return Math.max((p.valorOC || 0) - (p.valorFacturado || 0), 0);
}
