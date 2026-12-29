/** El usuario es el director o el responsable del proyecto (misma regla que ProyectoAcceso en la API). */
export function esDelEquipo(p: any, usuarioId?: string | null): boolean {
  return !!usuarioId && (p.responsable?.id === usuarioId || p.director?.id === usuarioId);
}
