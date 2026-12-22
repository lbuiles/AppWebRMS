import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import Swal from 'sweetalert2';
import { SocialAuthService, GoogleLoginProvider } from '@abacritt/angularx-social-login';
import { AuthService } from '../../core/auth/auth.service';

/** Foto del usuario. Si no hay foto real, al tocarla se trae de Google (una sola vez; queda guardada en el servidor). */
@Component({
  selector: 'app-avatar-usuario',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @let u = auth.usuarioActual();
    @if (auth.tieneFotoReal()) {
      <img [src]="u!.fotoUrl" referrerpolicy="no-referrer" [alt]="'Foto de ' + u!.nombre"
           class="block w-10 h-10 rounded-full object-cover border-2 border-[#ffb31c]">
    } @else {
      <button type="button" (click)="traerFoto()" aria-label="Traer mi foto de Google" title="Toca para traer tu foto de Google"
              class="block w-10 h-10 rounded-full bg-[#ffb31c] text-[#172a63] text-sm font-bold">{{ iniciales(u?.nombre) }}</button>
    }`
})
export class AvatarUsuarioComponent {
  public auth = inject(AuthService);
  private socialAuth = inject(SocialAuthService);

  iniciales(nombre?: string): string {
    return (nombre || 'U').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  async traerFoto() {
    const ok = await this.auth.traerFotoDeGoogle(
      () => this.socialAuth.getAccessToken(GoogleLoginProvider.PROVIDER_ID));
    if (!ok) {
      Swal.fire({ toast: true, position: 'top-end', icon: 'info', timer: 4000, showConfirmButton: false,
        title: 'No se pudo traer la foto', text: 'Vuelve a intentarlo tocando tu avatar.' });
    }
  }
}
