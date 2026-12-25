// Cálculos con fechas de calendario escritas como 'YYYY-MM-DD'.
// "Hoy" es siempre la fecha de Lima (hoyEnLima), esté donde esté el aparato.

import type { FechaISO } from './tipos';

const MILISEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

// Convierte el texto en una fecha local (a las 00:00).
export function aFecha(f: FechaISO): Date {
  const [anio, mes, dia] = f.split('-').map(Number);
  return new Date(anio, mes - 1, dia);
}

function dosCifras(n: number): string {
  return String(n).padStart(2, '0');
}

export function hoyISO(ahora: Date = new Date()): FechaISO {
  return `${ahora.getFullYear()}-${dosCifras(ahora.getMonth() + 1)}-${dosCifras(ahora.getDate())}`;
}

// La fecha de hoy en Lima, aunque el aparato tenga otra zona horaria.
export function hoyEnLima(ahora: Date = new Date()): FechaISO {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
}

export function sumarDias(f: FechaISO, n: number): FechaISO {
  const fecha = aFecha(f);
  fecha.setDate(fecha.getDate() + n);
  return hoyISO(fecha);
}

// Negativo si "hasta" es anterior a "desde".
export function diasEntre(desde: FechaISO, hasta: FechaISO): number {
  const diferencia = aFecha(hasta).getTime() - aFecha(desde).getTime();
  // Se redondea porque un cambio de horario puede dar días de 23 o 25 horas.
  return Math.round(diferencia / MILISEGUNDOS_POR_DIA);
}

// Ejemplo: "martes, 29 de diciembre".
export function fechaLarga(f: FechaISO): string {
  return aFecha(f).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
}

// Ejemplo: "7 de diciembre".
export function diaYMes(f: FechaISO): string {
  return aFecha(f).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' });
}

// En Perú setiembre se abrevia "set".
const MESES_CORTOS = 'ene feb mar abr may jun jul ago set oct nov dic'.split(' ');

// Ejemplo: "7 dic".
export function fechaCorta(f: FechaISO): string {
  const fecha = aFecha(f);
  return `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]}`;
}

// El nombre de un mes 'YYYY-MM', en minúsculas. Ejemplo: "diciembre".
export function nombreMes(mes: string): string {
  const nombre = aFecha(`${mes}-01`).toLocaleDateString('es-PE', { month: 'long' });
  return nombre.toLowerCase(); // suelto, algunos aparatos lo dan con mayúscula
}

// Para encabezados. Ejemplo: "Martes 29 de diciembre".
export function fechaTitulo(f: FechaISO): string {
  const texto = fechaLarga(f).replace(',', '');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// El mes de una fecha, como 'YYYY-MM' (por ejemplo '2026-12').
export function mesDe(f: FechaISO): string {
  return f.slice(0, 7);
}

export function mismoMes(a: FechaISO, b: FechaISO): boolean {
  return mesDe(a) === mesDe(b);
}
