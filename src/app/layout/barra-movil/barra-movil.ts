import { Component, inject, computed, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MenuService } from '../../services/menu';
import { AuthService } from '../../core/auth/auth.service';
import { PendientesService } from '../../core/services/pendientes';

const CUADRILLAS = {
  ruta: '/proyectos/cuadrillas', nombre: 'Cuadrillas',
  icono: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z'
};

/** Celular: accesos principales al alcance del pulgar. "Más" abre el menú completo. */
@Component({
  selector: 'app-barra-movil',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <nav aria-label="Accesos rápidos" class="lg:hidden shrink-0 flex bg-white border-t border-slate-200 px-1 pt-1"
         style="padding-bottom: max(env(safe-area-inset-bottom), 4px)">
      @for (i of accesos(); track i.ruta) {
        @let activo = esActiva(i.ruta);
        <a [routerLink]="i.ruta" [attr.aria-current]="activo ? 'page' : null"
           class="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-[52px] text-[11px] font-semibold"
           [class.text-[#1e3a8a]]="activo" [class.text-slate-500]="!activo">
          <svg class="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="i.icono"/>
          </svg>
          {{ i.nombre }}
          @if (i.aviso) { <i class="absolute top-1.5 left-1/2 ml-2 w-2.5 h-2.5 rounded-full bg-[#ffb31c] border-2 border-white" aria-hidden="true"></i> }
        </a>
      }
      <button type="button" (click)="menu.toggle()" aria-label="Abrir menú"
              class="flex-1 flex flex-col items-center justify-center gap-1 min-h-[52px] text-[11px] font-semibold text-slate-500">
        <svg class="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
        </svg>
        Más
      </button>
    </nav>`
})
export class BarraMovilComponent {
  public menu = inject(MenuService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private pendientes = inject(PendientesService);

  /** También en las pantallas internas (una división marca Proyectos), salvo Cuadrillas, que tiene su propio acceso. */
  public esActiva(ruta: string): boolean {
    const url = this.router.url.split(/[?#]/)[0];
    if (ruta === '/proyectos' && url.startsWith(CUADRILLAS.ruta)) return !this.accesos().some(a => a.ruta === CUADRILLAS.ruta);
    return url === ruta || url.startsWith(ruta + '/');
  }

  /** Panel, Proyectos, Tareas y Cuadrillas si el usuario los tiene; los lugares libres se llenan con sus otros módulos. */
  public accesos = computed(() => {
    const items = this.menu.items();
    const principales = ['/panel', '/proyectos', '/tareas'];
    const lista = principales.map(r => items.find(i => i.ruta === r)).filter(Boolean);
    if (items.length && this.auth.hasPermission('proyectos.cuadrillas.ver')) lista.push(CUADRILLAS);
    lista.push(...items.filter(i => !principales.includes(i.ruta)).slice(0, Math.max(0, 4 - lista.length)));
    return lista.map(i => ({
      ruta: i.ruta, icono: i.icono, nombre: i.ruta === '/panel' ? 'Inicio' : i.nombre,
      aviso: (i.ruta === '/proyectos' && this.pendientes.criticos() > 0) || (i.ruta === '/tareas' && this.pendientes.tareasHoy() > 0)
    }));
  });
}
