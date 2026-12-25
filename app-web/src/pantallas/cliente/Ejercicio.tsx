// Detalle de un ejercicio: video, pasos y casillas para anotar el peso.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { VideoEjercicio } from '../../componentes/VideoEjercicio';
import { useApp } from '../../datos/ContextoApp';
import { useAvisarError, useCargar } from '../../datos/useCargar';
import { colores, espacio, letras, tamano } from '../../tema';

export default function Ejercicio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Con "key", al cambiar de ejercicio las casillas empiezan vacías.
  return <Detalle key={id} id={id} />;
}

function Detalle({ id }: { id: string }) {
  const { repo } = useApp();
  const router = useRouter();
  const pedir = useCallback(() => repo.catalogo(), [repo]);
  const { datos, error } = useCargar(pedir);

  if (!datos && !error) return <Cargando />;
  const ejercicio = datos?.ejercicios[id];

  function volver() {
    if (router.canGoBack()) router.back();
    else router.replace('/cliente/inicio');
  }

  return (
    <Pantalla titulo={ejercicio?.nombre ?? 'Ejercicio'}>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && !ejercicio && <Mensaje tipo="error" texto="Ese ejercicio no existe" />}
      {ejercicio && (
        <>
          <VideoEjercicio url={ejercicio.videoUrl} />
          <Pasos pasos={ejercicio.pasos} />
          <AnotarPeso ejercicioId={id} />
        </>
      )}
      <Boton texto="Volver" variante="secundario" onPress={volver} />
    </Pantalla>
  );
}

function Pasos({ pasos }: { pasos: string[] }) {
  return (
    <View style={estilos.bloque}>
      {pasos.map((paso, i) => (
        <View key={`${i}-${paso}`} style={estilos.paso}>
          <Text style={estilos.numero}>{i + 1}</Text>
          <Text style={estilos.texto}>{paso}</Text>
        </View>
      ))}
    </View>
  );
}

// Convierte lo escrito en número; acepta coma decimal. Vacío = no es número.
function aNumero(texto: string): number {
  return texto.trim() === '' ? NaN : Number(texto.trim().replace(',', '.'));
}

function AnotarPeso({ ejercicioId }: { ejercicioId: string }) {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [peso, setPeso] = useState('');
  const [reps, setReps] = useState('');
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState('');
  const [enviando, setEnviando] = useState(false);

  // La pantalla queda abierta al cambiar de pestaña: al volver, se limpia.
  useFocusEffect(
    useCallback(() => {
      setPeso('');
      setReps('');
      setError('');
      setGuardado('');
    }, []),
  );

  async function guardar() {
    setError('');
    setGuardado('');
    const kg = aNumero(peso);
    const veces = aNumero(reps);
    // Peso 0 vale (ejercicios sin peso); las repeticiones van de 1 en adelante.
    if (!(kg >= 0 && Number.isFinite(kg)) || !(Number.isInteger(veces) && veces >= 1)) {
      setError('Escribe el peso y las repeticiones');
      return;
    }
    setEnviando(true);
    try {
      await repo.guardarProgreso(ejercicioId, kg, veces);
      setGuardado(`Guardado: ${kg} kg × ${veces}`);
    } catch (fallo) {
      setError(avisar(fallo));
    }
    setEnviando(false);
  }

  return (
    <View style={estilos.bloque}>
      <Campo etiqueta="Peso (kg)" tipo="numero" valor={peso} onCambiar={setPeso} />
      <Campo etiqueta="Repeticiones" tipo="numero" valor={reps} onCambiar={setReps} />
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {guardado !== '' && <Mensaje tipo="ok" texto={guardado} />}
      <Boton texto="Guardar" onPress={guardar} deshabilitado={enviando} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacio.medio },
  paso: { flexDirection: 'row', gap: espacio.medio },
  numero: { width: 24, fontFamily: letras.numero, fontSize: 24, color: colores.tinta },
  texto: { flex: 1, fontFamily: letras.normal, fontSize: tamano.normal, color: colores.tinta },
});
