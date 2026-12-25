// La parte "pura" de la copia de pagos en Google Sheets: arma las filas, las
// direcciones de la API y el JWT de la cuenta de servicio. No usa nada de Deno,
// así que también se prueba con Jest (app-web/supabase-tests/hoja.test.ts).

// La pestaña de la hoja se llama "Pagos" y usa las columnas A a E.
export const ENCABEZADO = ['Fecha', 'Cliente', 'Monto (S/)', 'Vence', 'Estado'];
export const RANGO_PAGOS = 'Pagos!A:E';

export type PagoParaHoja = {
  fecha: string; // 'AAAA-MM-DD'
  nombreCliente: string;
  monto: number;
  venceDespues: string; // 'AAAA-MM-DD'
  anulado: boolean;
};

// '2026-12-22' → '22/12/2026'
export function fechaDeHoja(iso: string): string {
  const [anio, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${anio}`;
}

// Google tomaría "=algo" como fórmula. Con un apóstrofo delante queda como
// texto (el apóstrofo no se ve en la hoja).
function textoSeguro(texto: string): string {
  return /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
}

// La fila de un pago: ['22/12/2026', 'Camila Rojas', 70, '21/01/2027', 'Pagado'].
// Un pago anulado va sin "Vence" y dice "Anulado". Nunca lleva el celular.
export function filaDePago(p: PagoParaHoja): (string | number)[] {
  return [
    fechaDeHoja(p.fecha),
    textoSeguro(p.nombreCliente),
    Number(p.monto),
    p.anulado ? '' : fechaDeHoja(p.venceDespues),
    p.anulado ? 'Anulado' : 'Pagado',
  ];
}

// El id de la hoja, de 'https://docs.google.com/spreadsheets/d/<id>/edit...'.
// Otra cosa → null. (La app tiene una copia en app-web/src/dominio/hoja.ts:
// si cambias esto, cambia también aquella.)
export function idDeHoja(url: string): string | null {
  const encontrado = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(
    url.trim(),
  );
  return encontrado ? encontrado[1] : null;
}

// 'Pagos!A7:E7' → 7 (Google dice así dónde quedó la fila agregada).
export function filaDeRango(rango: string): number | null {
  const encontrado = /![A-Z]+(\d+)/.exec(rango);
  return encontrado ? Number(encontrado[1]) : null;
}

// 7 → 'Pagos!A7:E7'
export function rangoDeFila(fila: number): string {
  return `Pagos!A${fila}:E${fila}`;
}

// ---------- Direcciones de la API de Google Sheets (v4) ----------

const API = 'https://sheets.googleapis.com/v4/spreadsheets';

// Agrega una fila al final de la tabla.
export function urlAgregar(idHoja: string): string {
  return (
    `${API}/${idHoja}/values/${encodeURIComponent(RANGO_PAGOS)}:append` +
    '?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS'
  );
}

// Reemplaza una fila que ya estaba (por ejemplo, al anular).
export function urlCambiar(idHoja: string, fila: number): string {
  return `${API}/${idHoja}/values/${encodeURIComponent(rangoDeFila(fila))}?valueInputOption=USER_ENTERED`;
}

// ---------- Qué avisos del webhook se atienden ----------

type Evento = {
  type?: string;
  record?: { anulado?: boolean } | null;
  old_record?: { anulado?: boolean } | null;
};

// Un pago nuevo, o uno que se acaba de anular. Los demás cambios (por ejemplo,
// cuando esta misma función guarda la fila) no hacen nada: así no se llama sola.
export function debeCopiar(evento: Evento | null | undefined): boolean {
  if (evento?.type === 'INSERT') return true;
  if (evento?.type === 'UPDATE') return evento.record?.anulado !== evento.old_record?.anulado;
  return false;
}

// ---------- El secreto del webhook ----------

// ¿La cabecera trae el secreto? Se comparan las huellas SHA-256 byte por byte
// sin cortar al primer error: así tarda lo mismo acierte o no, y nadie puede
// adivinar el secreto letra por letra midiendo el tiempo.
export async function secretoCorrecto(
  recibido: string | null | undefined,
  esperado: string | null | undefined,
): Promise<boolean> {
  if (!esperado) return false; // sin secreto puesto, nadie entra
  const huella = async (texto: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
  const [a, b] = await Promise.all([huella(recibido ?? ''), huella(esperado)]);
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a[i] ^ b[i];
  return diferencia === 0;
}

// ---------- Copiar de a lotes ----------

// Lo que pide tomar_pagos_para_hoja() de una vez (igual que "limit 20" en SQL).
export const LOTE = 20;
// Una llamada deja de pedir lotes nuevos pasado este tiempo (milisegundos).
export const TIEMPO_MAXIMO_MS = 60_000;

export type PasosDeCopia<P extends { id: string }> = {
  tomar: () => Promise<P[]>; // tomar_pagos_para_hoja()
  copiar: (pago: P) => Promise<void>; // escribe en Google y llama terminar_pago_hoja()
  soltar: (ids: string[]) => Promise<void>; // soltar_pagos_hoja()
  ahora: () => number; // milisegundos (Date.now)
};

// Toma lotes de pagos pendientes y los copia en orden, hasta que no quede
// ninguno o pase TIEMPO_MAXIMO_MS. Si uno falla, suelta ese y los que faltaban
// del lote (para que el próximo aviso los reintente) y vuelve a lanzar el error.
// Devuelve cuántos pagos copió.
export async function copiarEnLotes<P extends { id: string }>(
  pasos: PasosDeCopia<P>,
): Promise<number> {
  const inicio = pasos.ahora();
  let copiados = 0;
  while (pasos.ahora() - inicio < TIEMPO_MAXIMO_MS) {
    const lote = await pasos.tomar();
    if (lote.length === 0) break;
    for (let i = 0; i < lote.length; i++) {
      try {
        await pasos.copiar(lote[i]);
      } catch (fallo) {
        // Si soltar también falla, a los 2 minutos se pueden tomar igual.
        await pasos.soltar(lote.slice(i).map((p) => p.id)).catch(() => {});
        throw fallo;
      }
      copiados++;
    }
  }
  return copiados;
}

// ---------- Permiso de Google: JWT firmado con la cuenta de servicio ----------

export type CuentaServicio = { client_email: string; private_key: string };

export const ALCANCE = 'https://www.googleapis.com/auth/spreadsheets';
export const URL_TOKEN = 'https://oauth2.googleapis.com/token';

// Base64 "para URL" (sin =, con - y _), como lo pide JWT.
function base64url(bytes: Uint8Array): string {
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const deTexto = (texto: string) => base64url(new TextEncoder().encode(texto));

// La clave PEM ("-----BEGIN PRIVATE KEY-----...") a la forma que pide WebCrypto.
async function importarClave(pem: string): Promise<CryptoKey> {
  const base64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bytes = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8',
    bytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

// El JWT que se cambia por un token de Google. Vale 1 hora desde "ahora" (segundos).
export async function crearJwt(cuenta: CuentaServicio, ahora: number): Promise<string> {
  const cabecera = deTexto(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = deTexto(
    JSON.stringify({
      iss: cuenta.client_email,
      scope: ALCANCE,
      aud: URL_TOKEN,
      iat: ahora,
      exp: ahora + 3600,
    }),
  );
  const clave = await importarClave(cuenta.private_key);
  const firma = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    clave,
    new TextEncoder().encode(`${cabecera}.${cuerpo}`),
  );
  return `${cabecera}.${cuerpo}.${base64url(new Uint8Array(firma))}`;
}
