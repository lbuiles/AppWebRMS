import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BusquedaGlobalComponent } from '../busqueda-global/busqueda-global';
import { CampanaNotificacionesComponent } from '../campana-notificaciones/campana-notificaciones';
import { AvatarUsuarioComponent } from '../avatar-usuario/avatar-usuario';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, BusquedaGlobalComponent, CampanaNotificacionesComponent, AvatarUsuarioComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './header.html'
})
export class HeaderComponent {
  /** "Martes, 22 de diciembre" */
  get hoy(): string {
    const t = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
}
