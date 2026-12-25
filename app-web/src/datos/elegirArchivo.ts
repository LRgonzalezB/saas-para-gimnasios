// Abre el selector de archivos del navegador (en el celular ofrece grabar con
// la cámara). Devuelve null si la persona no elige nada.

export function elegirArchivo(): Promise<File | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolver) => {
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = 'video/*';
    entrada.onchange = () => resolver(entrada.files?.[0] ?? null);
    entrada.oncancel = () => resolver(null);
    entrada.click();
  });
}
