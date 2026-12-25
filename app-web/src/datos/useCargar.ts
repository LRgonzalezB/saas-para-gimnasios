// Para pedir datos al repositorio desde una pantalla. Si el gym está suspendido
// manda a /suspendido; con cualquier otro error devuelve el mensaje para mostrar.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { ErrorApp, mensajeDeError } from './errores';

// Devuelve el texto a mostrar ('' si se fue a la pantalla de suspendido).
export function useAvisarError() {
  const router = useRouter();
  return useCallback(
    (fallo: unknown): string => {
      if (fallo instanceof ErrorApp && fallo.codigo === 'suspendido') {
        router.replace('/suspendido');
        return '';
      }
      return mensajeDeError(fallo);
    },
    [router],
  );
}

// Pide los datos cada vez que se abre la pantalla (así no quedan viejos).
// "pedir" tiene que venir de useCallback para no repetirse sin parar.
export function useCargar<T>(pedir: () => Promise<T>) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState('');
  const avisar = useAvisarError();

  useFocusEffect(
    useCallback(() => {
      let vigente = true; // evita guardar la respuesta si ya salió de la pantalla
      pedir()
        .then((nuevos) => {
          if (!vigente) return;
          setDatos(nuevos);
          setError('');
        })
        .catch((fallo) => {
          if (vigente) setError(avisar(fallo));
        });
      return () => {
        vigente = false;
      };
    }, [pedir, avisar]),
  );

  // setDatos sirve para cambiar en pantalla algo que ya se guardó en el servidor.
  return { datos, error, setDatos };
}
