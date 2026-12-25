// El error propio de la app: un código para el programa y un mensaje en
// español para mostrarlo en la pantalla.

export type CodigoError =
  | 'credenciales'
  | 'codigo_invalido'
  | 'celular_invalido'
  | 'sin_permiso'
  | 'suspendido'
  | 'pago_no_es_el_ultimo'
  | 'video_invalido'
  | 'hoja_invalida'
  | 'red'
  | 'desconocido';

export const MENSAJE_HOJA_INVALIDA = 'Pega la dirección de una hoja de Google Sheets.';

export class ErrorApp extends Error {
  constructor(
    public codigo: CodigoError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorApp';
  }
}

// El texto que se muestra en pantalla para cualquier error.
export function mensajeDeError(error: unknown): string {
  return error instanceof ErrorApp ? error.message : 'Algo salió mal. Inténtalo de nuevo';
}
