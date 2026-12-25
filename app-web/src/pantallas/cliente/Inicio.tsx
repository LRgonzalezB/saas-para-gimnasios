// Inicio del cliente: su mensualidad, cuántas veces vino este mes y los
// ejercicios que le tocan hoy.

import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { TarjetaEstado } from '../../componentes/TarjetaEstado';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { diaDeHoy, proximoDia } from '../../dominio/rutinas';
import type { DiaRutina, Ejercicio, Rutina } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';

export default function Inicio() {
  const { repo, hoy } = useApp();
  const pedir = useCallback(
    () => Promise.all([repo.miCliente(), repo.catalogo(), repo.asistenciasDelMes()]),
    [repo],
  );
  const { datos, error } = useCargar(pedir);

  if (!datos) {
    if (!error) return <Cargando />;
    return (
      <Pantalla titulo="Inicio">
        <Mensaje tipo="error" texto={error} />
      </Pantalla>
    );
  }

  const [cliente, { rutinas, ejercicios }, veces] = datos;
  const rutina = rutinas.find((r) => r.id === cliente.rutinaId);

  return (
    <Pantalla titulo={`Hola, ${cliente.nombre.split(' ')[0]}`}>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <TarjetaEstado vence={cliente.vence} hoy={hoy()} />
      <Text style={estilos.asistencias}>
        Este mes viniste {veces} {veces === 1 ? 'vez' : 'veces'}
      </Text>
      <HoyToca rutina={rutina} hoy={hoy()} ejercicios={ejercicios} />
    </Pantalla>
  );
}

type PropsHoy = { rutina?: Rutina; hoy: string; ejercicios: Record<string, Ejercicio> };

// Los ejercicios de hoy, el descanso o la invitación a elegir rutina.
function HoyToca({ rutina, hoy, ejercicios }: PropsHoy) {
  if (!rutina || rutina.dias.length === 0) return <SinRutina />;
  const dia = diaDeHoy(rutina, hoy);
  if (dia) return <RutinaDeHoy dia={dia} ejercicios={ejercicios} />;
  const proximo = proximoDia(rutina, hoy);
  return (
    <View style={estilos.bloque}>
      <Text style={estilos.subtitulo}>Hoy toca descansar</Text>
      {proximo && <Text style={estilos.proximo}>Tu próximo día: {proximo.nombre}</Text>}
    </View>
  );
}

type PropsRutina = { dia: DiaRutina; ejercicios: Record<string, Ejercicio> };

// La lista de hoy: al tocar un ejercicio se abre su detalle.
function RutinaDeHoy({ dia, ejercicios }: PropsRutina) {
  const router = useRouter();
  return (
    <View style={estilos.bloque}>
      <Text style={estilos.subtitulo}>{dia.nombre}</Text>
      {/* La clave lleva la posición: un ejercicio puede repetirse en el mismo día. */}
      {dia.ejercicios.map(({ ejercicioId, series }, i) => (
        <Pressable
          key={`${i}-${ejercicioId}`}
          accessibilityRole="button"
          style={estilos.fila}
          onPress={() => router.push(`/cliente/ejercicio/${ejercicioId}`)}
        >
          <Text style={estilos.nombre}>{ejercicios[ejercicioId]?.nombre ?? ejercicioId}</Text>
          <Text style={estilos.series}>{series}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function SinRutina() {
  const router = useRouter();
  return (
    <View style={estilos.bloque}>
      <Text style={estilos.subtitulo}>Aún no tienes rutina</Text>
      <Boton texto="Elegir rutina" onPress={() => router.push('/cliente/rutinas')} />
    </View>
  );
}

const estilos = StyleSheet.create({
  asistencias: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  bloque: { gap: espacio.chico },
  subtitulo: { fontFamily: letras.titulo, fontSize: 28, color: colores.tinta },
  fila: {
    minHeight: 64,
    padding: espacio.medio,
    justifyContent: 'center',
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  nombre: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  proximo: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.suave },
  series: { fontFamily: letras.normal, fontSize: tamano.chico, color: colores.suave },
});
