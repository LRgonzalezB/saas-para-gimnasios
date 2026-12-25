// Se usa cuando no hay datos de Supabase: nadie puede entrar con su cuenta y
// solo funciona el modo demo.

import type { Sesion } from '../dominio/tipos';
import { ErrorApp } from './errores';
import { RepositorioMemoria } from './memoria';

export const MENSAJE_SIN_SERVIDOR = 'Falta configurar el servidor (ver GUIA.md)';

export class RepositorioSinServidor extends RepositorioMemoria {
  async iniciarSesion(): Promise<Sesion> {
    throw new ErrorApp('desconocido', MENSAJE_SIN_SERVIDOR);
  }

  async canjearInvitacion(): Promise<Sesion> {
    throw new ErrorApp('desconocido', MENSAJE_SIN_SERVIDOR);
  }
}
