// Reglas de los videos que comparten las dos versiones del repositorio.

import { TAMANO_MAXIMO_VIDEO_MB, TIPOS_VIDEO } from '../config';
import { ErrorApp } from './errores';

// Lo mínimo que se necesita de un archivo (un File del navegador lo cumple).
export type ArchivoVideo = Blob & { type: string; size: number };

export const MENSAJE_VIDEO_INVALIDO = `El video debe ser MP4, WebM o MOV y pesar menos de ${TAMANO_MAXIMO_VIDEO_MB} MB.`;

const EXTENSIONES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

// Se revisa antes de subir, para no gastar datos en un archivo que no sirve.
export function revisarVideo({ type, size }: ArchivoVideo): void {
  if (!TIPOS_VIDEO.includes(type) || size > TAMANO_MAXIMO_VIDEO_MB * 1024 * 1024) {
    throw new ErrorApp('video_invalido', MENSAJE_VIDEO_INVALIDO);
  }
}

// Dónde queda el archivo. La marca de tiempo hace que cada subida tenga una
// dirección nueva (así nadie sigue viendo el video viejo guardado).
export function rutaDeVideo(
  ejercicioId: string,
  { type }: ArchivoVideo,
  gimnasioId: string | null,
): string {
  return `${gimnasioId ?? 'comun'}/${ejercicioId}-${Date.now()}.${EXTENSIONES[type]}`;
}
