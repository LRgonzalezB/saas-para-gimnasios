// Qué rutinas puede usar un gym, qué días se entrena y los mejores pesos.

import { aFecha } from './fechas';
import type { DiaRutina, Equipo, FechaISO, RegistroProgreso, Rutina } from './tipos';

// Una rutina sirve si el gym tiene todo el equipo que pide.
export function rutinasDisponibles(
  rutinas: Rutina[],
  equipoGym: Equipo[],
  objetivo: string | 'Todas',
): Rutina[] {
  return rutinas.filter(
    (r) =>
      r.equipo.every((e) => equipoGym.includes(e)) &&
      (objetivo === 'Todas' || r.objetivo === objetivo),
  );
}

export function objetivosDe(rutinas: Rutina[]): string[] {
  return [...new Set(rutinas.map((r) => r.objetivo))];
}

// Lunes = 0 … domingo = 6, como diaSemana.
function numeroDeDia(fecha: FechaISO): number {
  // getDay() cuenta desde el domingo (0); con + 6 pasa a contar desde el lunes.
  return (aFecha(fecha).getDay() + 6) % 7;
}

// El día de la rutina que cae hoy, o null si hoy toca descansar.
export function diaDeHoy(rutina: Rutina, hoy: FechaISO): DiaRutina | null {
  const numero = numeroDeDia(hoy);
  return rutina.dias.find((d) => d.diaSemana === numero) ?? null;
}

// El siguiente día de la rutina después de hoy, dando la vuelta a la semana.
export function proximoDia(rutina: Rutina, hoy: FechaISO): DiaRutina | null {
  for (let faltan = 1; faltan <= 7; faltan++) {
    const numero = (numeroDeDia(hoy) + faltan) % 7;
    const dia = rutina.dias.find((d) => d.diaSemana === numero);
    if (dia) return dia;
  }
  return null;
}

const SEMANA = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['X', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
];

// Los siete días, marcando los de la rutina.
export function diasDeLaSemana(rutina: Rutina) {
  return SEMANA.map(([letra, nombre], i) => ({
    letra,
    nombre,
    toca: rutina.dias.some((d) => d.diaSemana === i),
  }));
}

// El equipo que piden las rutinas y el gym no tiene, sin repetir.
export function equipoQueFalta(rutinas: Rutina[], equipoGym: Equipo[]): Equipo[] {
  const pedido = rutinas.flatMap((r) => r.equipo);
  return [...new Set(pedido.filter((e) => !equipoGym.includes(e)))];
}

// El mayor peso levantado en cada ejercicio (la clave es el id del ejercicio).
export function mejoresPesos(registros: RegistroProgreso[]): Record<string, number> {
  const mejores: Record<string, number> = {};
  for (const { ejercicioId, pesoKg } of registros) {
    mejores[ejercicioId] = Math.max(pesoKg, mejores[ejercicioId] ?? 0);
  }
  return mejores;
}
