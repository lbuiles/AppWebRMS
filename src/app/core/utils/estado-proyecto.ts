/**
 * Etiqueta de estado de un proyecto del Tracker (paleta sobria): fondo blanco,
 * texto gris y un punto de color que identifica el estado. Los estilos están en
 * styles.scss (.chip-estado y .punto-*).
 */
export function claseEstadoProyecto(estado: string | null | undefined): string {
  switch ((estado ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()) {
    case 'PENDIENTE':              return 'chip-estado punto-pendiente';
    case 'PENDIENTE_PRELIMINARES': return 'chip-estado punto-preliminares';
    case 'EN_EJECUCION':           return 'chip-estado punto-ejecucion';
    case 'FINALIZADO_PARCIAL':     return 'chip-estado punto-parcial';
    case 'FINALIZADO_TOTAL':       return 'chip-estado punto-total';
    case 'INCUMPLIMIENTO':         return 'chip-estado punto-incumplimiento';
    default:                       return 'chip-estado';
  }
}
