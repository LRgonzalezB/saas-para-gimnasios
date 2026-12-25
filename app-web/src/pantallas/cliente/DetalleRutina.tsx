// Una rutina por dentro: sus días y ejercicios, y el botón para usarla.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { useAvisarError, useCargar } from '../../datos/useCargar';
import type { DiaRutina, Ejercicio } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';

export default function DetalleRutina() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Con "key", al cambiar de rutina todo empieza de cero.
  return <Detalle key={id} id={id} />;
}

function Detalle({ id }: { id: string }) {
  const { repo } = useApp();
  const router = useRouter();
  const pedir = useCallback(() => Promise.all([repo.catalogo(), repo.miCliente()]), [repo]);
  const { datos, error } = useCargar(pedir);

  if (!datos && !error) return <Cargando />;
  const rutina = datos?.[0].rutinas.find((r) => r.id === id);

  function volver() {
    if (router.canGoBack()) router.back();
    else router.replace('/cliente/rutinas');
  }

  return (
    <Pantalla titulo={rutina?.nombre ?? 'Rutina'}>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && !rutina && <Mensaje tipo="error" texto="Esa rutina no existe" />}
      {datos && rutina && (
        <>
          <Text style={estilos.detalle}>
            {rutina.objetivo} · {rutina.nivel} · {rutina.entrenador}
          </Text>
          {rutina.dias.map((dia) => (
            <Dia key={dia.nombre} dia={dia} ejercicios={datos[0].ejercicios} />
          ))}
          <UsarRutina rutinaId={id} esMia={datos[1].rutinaId === id} />
        </>
      )}
      <Boton texto="Volver" variante="secundario" onPress={volver} />
    </Pantalla>
  );
}

function Dia({ dia, ejercicios }: { dia: DiaRutina; ejercicios: Record<string, Ejercicio> }) {
  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.subtitulo}>{dia.nombre}</Text>
      {dia.ejercicios.map(({ ejercicioId, series }) => (
        <View key={ejercicioId}>
          <Text style={estilos.nombre}>{ejercicios[ejercicioId]?.nombre ?? ejercicioId}</Text>
          <Text style={estilos.detalle}>{series}</Text>
        </View>
      ))}
    </View>
  );
}

function UsarRutina({ rutinaId, esMia }: { rutinaId: string; esMia: boolean }) {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [elegida, setElegida] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const yaEsMia = esMia || elegida;

  async function usar() {
    setError('');
    setEnviando(true);
    try {
      await repo.elegirRutina(rutinaId);
      setElegida(true);
    } catch (fallo) {
      setError(avisar(fallo));
    }
    setEnviando(false);
  }

  return (
    <>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <Boton
        texto={yaEsMia ? 'Ya es tu rutina' : 'Usar esta rutina'}
        onPress={usar}
        deshabilitado={yaEsMia || enviando}
      />
    </>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    padding: espacio.medio,
    gap: espacio.chico,
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  subtitulo: { fontFamily: letras.titulo, fontSize: 24, color: colores.tinta },
  nombre: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  detalle: { fontFamily: letras.normal, fontSize: tamano.chico, color: colores.suave },
});
