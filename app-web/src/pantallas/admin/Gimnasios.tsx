// Super admin: tus gimnasios, cuánto cobraste este mes y cuánto falta.
// Cada gym es una TarjetaGimnasio. Cambia aquí los textos de arriba.

import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { CerrarSesion } from '../../componentes/CerrarSesion';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { soles } from '../../dominio/dinero';
import type { Gimnasio } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';
import { TarjetaGimnasio } from './TarjetaGimnasio';
import { useAccionesGimnasio } from './useAccionesGimnasio';

const sumarCuotas = (gimnasios: Gimnasio[]) => gimnasios.reduce((s, g) => s + g.cuotaSaas, 0);

export default function Gimnasios() {
  const { repo } = useApp();
  const router = useRouter();
  const pedir = useCallback(() => repo.gimnasios(), [repo]);
  const { datos, error, setDatos } = useCargar(pedir);
  const acciones = useAccionesGimnasio(setDatos);

  if (!datos && !error) return <Cargando />;

  // El error de guardar va fijo abajo para que se vea siempre.
  const barra = acciones.error !== '' && <Mensaje tipo="error" texto={acciones.error} />;

  return (
    <Pantalla titulo="Gimnasios" barra={barra}>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && <Resumen gimnasios={datos} />}
      <Boton texto="Nuevo gimnasio" onPress={() => router.push('/admin/nuevo-gimnasio')} />
      <Boton
        texto="Subir videos"
        variante="secundario"
        onPress={() => router.push('/admin/video')}
      />
      {datos?.map((gimnasio) => (
        <TarjetaGimnasio
          key={gimnasio.id}
          gimnasio={gimnasio}
          ocupado={acciones.ocupado}
          onCambiar={(cambios) => void acciones.cambiar(gimnasio.id, cambios)}
        />
      ))}
      <CerrarSesion />
    </Pantalla>
  );
}

// Las tres cifras de arriba. Un gym suspendido no cuenta como pendiente.
function Resumen({ gimnasios }: { gimnasios: Gimnasio[] }) {
  const activos = gimnasios.filter((g) => g.activo);
  const cobrado = sumarCuotas(gimnasios.filter((g) => g.pagadoMes));
  const pendiente = sumarCuotas(activos.filter((g) => !g.pagadoMes));
  return (
    <View style={estilos.cifras}>
      <Cifra id="activos" nombre="Activos" valor={String(activos.length)} />
      <Cifra id="cobrado" nombre="Cobrado este mes" valor={soles(cobrado)} />
      <Cifra id="pendiente" nombre="Pendiente" valor={soles(pendiente)} />
    </View>
  );
}

function Cifra({ id, nombre, valor }: { id: string; nombre: string; valor: string }) {
  return (
    <View testID={`cifra-${id}`} style={estilos.cifra}>
      <Text style={estilos.numero}>{valor}</Text>
      <Text style={estilos.nombre}>{nombre}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  cifras: { flexDirection: 'row', gap: espacio.chico },
  cifra: {
    flex: 1,
    padding: espacio.chico,
    alignItems: 'center',
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  numero: { fontFamily: letras.numero, fontSize: 28, color: colores.tinta, textAlign: 'center' },
  nombre: {
    fontFamily: letras.media,
    fontSize: tamano.chico,
    color: colores.suave,
    textAlign: 'center',
  },
});
