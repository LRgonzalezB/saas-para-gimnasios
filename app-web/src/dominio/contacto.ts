// Celular peruano, código de invitación, mensaje de WhatsApp y texto del QR.

import { DOMINIO_CORREO, PREFIJO_QR, URL_APP } from '../config';

const CODIGO_PERU = '51';

// Sin I, O, 0 ni 1 porque se confunden al escribirlos.
const LETRAS_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LARGO_CODIGO = 6;

// Código de la puerta de cada gym: en minúsculas y sin i, l, o, 0 ni 1.
// El servidor usa el mismo alfabeto (nuevo_codigo_qr).
const LETRAS_QR = 'abcdefghjkmnpqrstuvwxyz23456789';
const LARGO_QR = 8;

// Devuelve los 9 dígitos del celular, o null si no es válido.
export function normalizarCelular(texto: string): string | null {
  const limpio = texto.replace(/[\s-]/g, '');
  const partes = limpio.match(/^(?:\+?51)?(9\d{8})$/);
  return partes ? partes[1] : null;
}

export function correoDeCelular(celular9: string): string {
  return `${celular9}@${DOMINIO_CORREO}`;
}

function alAzar(letras: string, largo: number, azar: () => number): string {
  const letra = () => letras[Math.floor(azar() * letras.length)];
  return Array.from({ length: largo }, letra).join('');
}

export function generarCodigo(azar: () => number = Math.random): string {
  return alAzar(LETRAS_CODIGO, LARGO_CODIGO, azar);
}

export function generarCodigoQr(azar: () => number = Math.random): string {
  return alAzar(LETRAS_QR, LARGO_QR, azar);
}

// Cambia aquí el mensaje que recibe el cliente invitado. Si se conoce la
// dirección de la web, el enlace lleva directo a la pantalla del código.
export function enlaceWhatsApp(
  celular9: string,
  codigo: string,
  gimnasio: string,
  urlApp: string = URL_APP,
): string {
  const direccion = urlApp.replace(/\/+$/, ''); // sin "/" al final
  const mensaje = direccion
    ? `Hola, te invito a ${gimnasio} en Gym App. Entra a ${direccion}/invitacion y escribe el código: ${codigo}`
    : `Hola, te invito a ${gimnasio}. Abre Gym App, toca "Tengo un código" y escribe: ${codigo}`;
  return `https://wa.me/${CODIGO_PERU}${celular9}?text=${encodeURIComponent(mensaje)}`;
}

export function textoQrEntrada(codigoQr: string): string {
  return `${PREFIJO_QR}${codigoQr}`;
}

// Lo que el cliente escribe a mano (el código de debajo del QR, o el texto
// completo si lo pegó) convertido en el texto del QR.
export function codigoEscrito(texto: string): string {
  const limpio = texto.trim().toLowerCase(); // los códigos son en minúsculas
  return limpio.startsWith(PREFIJO_QR) ? limpio : textoQrEntrada(limpio);
}

// Devuelve el código del gym, o null si el QR no es de entrada.
export function leerQrEntrada(texto: string): string | null {
  if (!texto.startsWith(PREFIJO_QR)) return null;
  return texto.slice(PREFIJO_QR.length) || null;
}
