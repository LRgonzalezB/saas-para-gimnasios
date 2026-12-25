// Guarda los cambios de un gimnasio (pago, suspensión, equipo, hoja), de uno en uno.

import { type Dispatch, type SetStateAction, useRef, useState } from 'react';

import { useApp } from '../../datos/ContextoApp';
import { useAvisarError } from '../../datos/useCargar';
import type { Gimnasio } from '../../dominio/tipos';

export type Cambios = Partial<Pick<Gimnasio, 'pagadoMes' | 'activo' | 'equipo' | 'hojaUrl'>>;

// "setGimnasios" actualiza la lista que está en pantalla.
export function useAccionesGimnasio(setGimnasios: Dispatch<SetStateAction<Gimnasio[] | null>>) {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Frena un doble toque antes de que la pantalla alcance a apagar los botones.
  const enCurso = useRef(false);

  // El servidor pudo guardar aunque se perdiera la respuesta: se pide otra vez
  // la lista. Si tampoco se puede, queda la que había y el mensaje de error.
  async function revisar(fallo: unknown) {
    setError(avisar(fallo));
    try {
      setGimnasios(await repo.gimnasios());
    } catch {
      // El mensaje ya está a la vista.
    }
  }

  async function cambiar(id: string, cambios: Cambios) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError('');
    try {
      const nuevo = await repo.actualizarGimnasio(id, cambios);
      setGimnasios((lista) => lista && lista.map((g) => (g.id === id ? nuevo : g)));
    } catch (fallo) {
      await revisar(fallo);
    }
    enCurso.current = false;
    setOcupado(false);
  }

  return { error, ocupado, cambiar };
}
