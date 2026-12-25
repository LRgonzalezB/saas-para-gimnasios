// Registrar un pago, deshacerlo y dar de baja a un cliente.

import { type Dispatch, type SetStateAction, useRef, useState } from 'react';

import { useApp } from '../../datos/ContextoApp';
import { useAvisarError } from '../../datos/useCargar';
import type { Cliente, FechaISO, Gimnasio, Pago } from '../../dominio/tipos';

// Lo que muestra la pantalla de pagos.
export type DatosPagos = { clientes: Cliente[]; gimnasio: Gimnasio; pagosDeHoy: Pago[] };

const SIN_CONFIRMAR =
  'No se pudo confirmar el pago. Revisa la fecha del cliente antes de volver a intentarlo.';

// "setDatos" cambia lo que está en pantalla.
export function usePagos(setDatos: Dispatch<SetStateAction<DatosPagos | null>>) {
  const { repo, hoy } = useApp();
  const avisar = useAvisarError();
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Frena un doble toque antes de que la pantalla alcance a apagar los botones.
  const enCurso = useRef(false);

  const cambiar = (cambio: (datos: DatosPagos) => Partial<DatosPagos>) =>
    setDatos((actual) => actual && { ...actual, ...cambio(actual) });
  const conVence = (clientes: Cliente[], id: string, vence: FechaISO) =>
    clientes.map((c) => (c.id === id ? { ...c, vence } : c));

  // El servidor pudo guardar el cambio aunque se perdiera la respuesta: se vuelve
  // a pedir la lista. "sinLista" es el mensaje si tampoco se puede pedir.
  async function revisar(fallo: unknown, sinLista?: string) {
    const mensaje = avisar(fallo);
    if (!mensaje) return; // gym suspendido: ya se cambió de pantalla
    try {
      const [clientes, pagosDeHoy] = await Promise.all([
        repo.clientesDelGym(),
        repo.pagos(hoy(), hoy()),
      ]);
      cambiar(() => ({ clientes, pagosDeHoy }));
      setError(mensaje);
    } catch {
      setError(sinLista ?? mensaje);
    }
  }

  // Hace una sola operación a la vez. "siFalla" decide qué hacer con el error.
  async function unaVez(
    operacion: () => Promise<void>,
    siFalla: (fallo: unknown) => void | Promise<void>,
  ) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError('');
    try {
      await operacion();
    } catch (fallo) {
      await siFalla(fallo);
    }
    enCurso.current = false;
    setOcupado(false);
  }

  function pagar(cliente: Cliente) {
    return unaVez(async () => {
      const pago = await repo.registrarPago(cliente.id);
      cambiar((d) => ({
        clientes: conVence(d.clientes, cliente.id, pago.venceDespues),
        pagosDeHoy: [pago, ...d.pagosDeHoy], // el más nuevo primero
      }));
    }, (fallo) => revisar(fallo, SIN_CONFIRMAR)); // para no cobrar dos veces
  }

  function deshacer(pago: Pago) {
    return unaVez(async () => {
      await repo.anularPago(pago.id);
      cambiar((d) => ({
        clientes: conVence(d.clientes, pago.clienteId, pago.venceAntes),
        pagosDeHoy: d.pagosDeHoy.filter((p) => p.id !== pago.id),
      }));
    }, revisar);
  }

  function darDeBaja(cliente: Cliente) {
    return unaVez(async () => {
      await repo.darDeBaja(cliente.id);
      cambiar((d) => ({ clientes: d.clientes.filter((c) => c.id !== cliente.id) }));
    }, (fallo) => setError(avisar(fallo)));
  }

  return { error, ocupado, pagar, deshacer, darDeBaja };
}
