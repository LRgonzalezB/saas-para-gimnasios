// Reglas de la mensualidad: cuántos días quedan, quién debe y cuánto.

import { DIAS_AVISO, DIAS_MENSUALIDAD } from '../config';
import { diasEntre, sumarDias } from './fechas';
import type { Cliente, FechaISO, TipoSituacion } from './tipos';

export function diasRestantes(vence: FechaISO, hoy: FechaISO): number {
  return diasEntre(hoy, vence);
}

function enDias(n: number): string {
  return n === 1 ? '1 día' : `${n} días`;
}

// Color (tipo) y texto que se muestra sobre la mensualidad de un cliente.
export function situacion(vence: FechaISO, hoy: FechaISO): { tipo: TipoSituacion; texto: string } {
  const quedan = diasRestantes(vence, hoy);
  if (quedan < 0) return { tipo: 'mal', texto: `Venció hace ${enDias(-quedan)}` };
  if (quedan === 0) return { tipo: 'aviso', texto: 'Vence hoy' };
  const leQuedan = `${quedan === 1 ? 'Le queda' : 'Le quedan'} ${enDias(quedan)}`;
  return { tipo: quedan <= DIAS_AVISO ? 'aviso' : 'ok', texto: leQuedan };
}

// Si ya venció, el nuevo mes cuenta desde hoy; si no, se suma al final.
export function nuevoVencimiento(vence: FechaISO, hoy: FechaISO): FechaISO {
  const desde = diasRestantes(vence, hoy) < 0 ? hoy : vence;
  return sumarDias(desde, DIAS_MENSUALIDAD);
}

export function agruparClientes(
  clientes: Cliente[],
  hoy: FechaISO,
): { vencidos: Cliente[]; porVencer: Cliente[]; alDia: Cliente[] } {
  const ordenados = [...clientes].sort(
    (a, b) => diasRestantes(a.vence, hoy) - diasRestantes(b.vence, hoy),
  );
  const conTipo = (tipo: TipoSituacion) =>
    ordenados.filter((c) => situacion(c.vence, hoy).tipo === tipo);

  return { vencidos: conTipo('mal'), porVencer: conTipo('aviso'), alDia: conTipo('ok') };
}

// Una mensualidad por cada cliente vencido.
export function deudaTotal(clientes: Cliente[], hoy: FechaISO, mensualidad: number): number {
  return agruparClientes(clientes, hoy).vencidos.length * mensualidad;
}
