// Progreso del cliente: por ejercicio, su mejor peso, el gráfico y las últimas
// veces. Abajo, el botón para cerrar sesión.

import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Cargando } from '../../componentes/Cargando';
import { CerrarSesion } from '../../componentes/CerrarSesion';
import { Chip } from '../../componentes/Chip';
import { GraficoLinea } from '../../componentes/GraficoLinea';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { fechaCorta } from '../../dominio/fechas';
import { mejoresPesos } from '../../dominio/rutinas';
import type { Ejercicio, RegistroProgreso } from '../../dominio/tipos';
import { colores, espacio, letras, tamano } from '../../tema';

export default function Progreso() {
  const { repo } = useApp();
  const pedir = useCallback(() => Promise.all([repo.miProgreso(), repo.catalogo()]), [repo]);
  const { datos, error } = useCargar(pedir);

  if (!datos && !error) return <Cargando />;

  return (
    <Pantalla titulo="Progreso">
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && <Historial registros={datos[0]} ejercicios={datos[1].ejercicios} />}
      <CerrarSesion />
    </Pantalla>
  );
}

type PropsHistorial = { registros: RegistroProgreso[]; ejercicios: Record<string, Ejercicio> };

// Un filtro por ejercicio; empieza en el que se anotó más recientemente.
function Historial({ registros, ejercicios }: PropsHistorial) {
  const [elegido, setElegido] = useState<string | null>(null);
  if (registros.length === 0) return <Text style={estilos.detalle}>Aún no registras nada</Text>;

  // Del más nuevo al más viejo (los del mismo día ya vienen en ese orden).
  const recientes = [...registros].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ids = [...new Set(recientes.map((r) => r.ejercicioId))];
  const id = elegido ?? ids[0];
  const nombre = (ejercicioId: string) => ejercicios[ejercicioId]?.nombre ?? ejercicioId;

  const suyos = recientes.filter((r) => r.ejercicioId === id);
  const mejor = mejoresPesos(suyos)[id];
  const primero = suyos[suyos.length - 1];
  // Se redondea para que no salga algo como 2.5000000000000004.
  const subida = Math.round((mejor - primero.pesoKg) * 100) / 100;
  const puntos = [...suyos].reverse().map((r) => ({ id: r.id, fecha: r.fecha, kg: r.pesoKg }));

  return (
    <>
      <View style={estilos.filtros}>
        {ids.map((otro) => (
          <Chip
            key={otro}
            texto={nombre(otro)}
            activo={otro === id}
            onPress={() => setElegido(otro)}
          />
        ))}
      </View>
      <View>
        <Text style={estilos.subtitulo}>Tu mejor peso en {nombre(id).toLowerCase()}</Text>
        <Text testID="mejor-peso" style={estilos.mejor}>
          {mejor} kg
        </Text>
        {subida > 0 && <Text style={estilos.detalle}>{subida} kg más que la primera vez</Text>}
      </View>
      {/* Con "key", al cambiar de ejercicio vuelve a elegirse el último punto. */}
      <GraficoLinea key={id} puntos={puntos} />
      <View>
        <Text accessibilityRole="header" style={estilos.subtitulo}>
          Últimas veces
        </Text>
        {suyos.slice(0, 4).map((r) => (
          <View key={r.id} testID="ultima-vez" style={estilos.fila}>
            <Text style={estilos.texto}>{fechaCorta(r.fecha)}</Text>
            <Text style={estilos.peso}>{`${r.pesoKg} kg × ${r.reps}`}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.chico },
  subtitulo: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  mejor: { fontFamily: letras.numero, fontSize: 84, lineHeight: 92, color: colores.tinta },
  detalle: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.suave },
  fila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
    borderBottomWidth: 1,
    borderColor: colores.linea,
  },
  texto: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.tinta },
  peso: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
});
