import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import Swal from 'sweetalert2';
import { SocialAuthService, GoogleLoginProvider } from '@abacritt/angularx-social-login';
import { AuthService } from '../../core/auth/auth.service';

/** Foto del usuario, o sus iniciales si no tiene o no carga. Al tocarla se trae la foto actual de Google. */
@Component({
  selector: 'app-avatar-usuario',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @let u = auth.usuarioActual();
    @let foto = auth.tieneFotoReal() && u!.fotoUrl !== fallida() ? u!.fotoUrl : null;
    <button type="button" (click)="tocar(!!foto)" [attr.aria-label]="foto ? 'Actualizar mi foto' : 'Traer mi foto de Google'"
            [title]="foto ? 'Toca para actualizar tu foto' : 'Toca para traer tu foto de Google'"
            class="block w-10 h-10 shrink-0 rounded-full overflow-hidden bg-[#ffb31c] text-[#172a63] text-sm font-bold">
      @if (foto) {
        <img [src]="foto" referrerpolicy="no-referrer" alt="" (error)="fallida.set(foto)"
             class="block w-10 h-10 rounded-full object-cover border-2 border-[#ffb31c]">
      } @else { {{ iniciales(u?.nombre) }} }
    </button>`
})
export class AvatarUsuarioComponent {
  public auth = inject(AuthService);
  private socialAuth = inject(SocialAuthService);

  /** Dirección que no cargó: se muestran las iniciales hasta que haya otra. */
  public fallida = signal('');

  iniciales(nombre?: string): string {
    return (nombre || 'U').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  tocar(tieneFoto: boolean) {
    if (!tieneFoto) { this.traerFoto(); return; }
    Swal.fire({
      title: '¿Actualizar tu foto?', text: 'Se trae la foto que tienes ahora en tu cuenta de Google.',
      showCancelButton: true, confirmButtonText: 'Actualizar', cancelButtonText: 'Cancelar', confirmButtonColor: '#1e3a8a',
      // Desde el propio clic (no después de cerrar): si no, Safari bloquea la ventana de Google
      preConfirm: () => { this.traerFoto(); }
    });
  }

  private async traerFoto() {
    const ok = await this.auth.traerFotoDeGoogle(
      () => this.socialAuth.getAccessToken(GoogleLoginProvider.PROVIDER_ID));
    Swal.fire({ toast: true, position: 'top-end', icon: ok ? 'success' : 'info', timer: 4000, showConfirmButton: false,
      title: ok ? 'Foto actualizada' : 'No se pudo traer la foto', text: ok ? '' : 'Vuelve a intentarlo tocando tu avatar.' });
  }
}
