// Catálogo de rutinas: las que el gym puede hacer con su equipo, con filtro
// por objetivo. La del cliente sale primera.

import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Cargando } from '../../componentes/Cargando';
import { Chip } from '../../componentes/Chip';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import {
  diasDeLaSemana,
  equipoQueFalta,
  objetivosDe,
  rutinasDisponibles,
} from '../../dominio/rutinas';
import type { Equipo, Rutina } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';

const NOMBRE_EQUIPO: Record<Equipo, string> = {
  barra: 'barra',
  mancuernas: 'mancuernas',
  maquinas: 'máquinas',
  'pesas rusas': 'pesas rusas',
};

export default function Rutinas() {
  const { repo } = useApp();
  const pedir = useCallback(
    () => Promise.all([repo.catalogo(), repo.miGimnasio(), repo.miCliente()]),
    [repo],
  );
  const { datos, error } = useCargar(pedir);
  const [objetivo, setObjetivo] = useState('Todas');

  if (!datos && !error) return <Cargando />;

  return (
    <Pantalla titulo="Rutinas">
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && (
        <Catalogo
          rutinas={datos[0].rutinas}
          equipo={datos[1].equipo}
          miRutinaId={datos[2].rutinaId}
          objetivo={objetivo}
          onFiltrar={setObjetivo}
        />
      )}
    </Pantalla>
  );
}

type PropsCatalogo = {
  rutinas: Rutina[];
  equipo: Rutina['equipo'];
  miRutinaId: string | null;
  objetivo: string;
  onFiltrar: (objetivo: string) => void;
};

function Catalogo({ rutinas, equipo, miRutinaId, objetivo, onFiltrar }: PropsCatalogo) {
  const posibles = rutinasDisponibles(rutinas, equipo, 'Todas');
  const esMia = (r: Rutina) => r.id === miRutinaId;
  const visibles = rutinasDisponibles(rutinas, equipo, objetivo).sort(
    (a, b) => Number(esMia(b)) - Number(esMia(a)),
  );

  return (
    <>
      <View style={estilos.filtros}>
        {['Todas', ...objetivosDe(posibles)].map((nombre) => (
          <Chip
            key={nombre}
            texto={nombre}
            activo={nombre === objetivo}
            onPress={() => onFiltrar(nombre)}
          />
        ))}
      </View>
      {visibles.map((rutina) => (
        <Tarjeta key={rutina.id} rutina={rutina} esMia={esMia(rutina)} />
      ))}
      <Ocultas
        cuantas={rutinas.length - posibles.length}
        falta={equipoQueFalta(rutinas, equipo)}
      />
    </>
  );
}

// Por qué hay rutinas que no salen.
function Ocultas({ cuantas, falta }: { cuantas: number; falta: Equipo[] }) {
  if (cuantas === 0) return null;
  const nombres = falta.map((e) => NOMBRE_EQUIPO[e]);
  const ultimo = nombres.pop();
  const lista = nombres.length > 0 ? `${nombres.join(', ')} ni ${ultimo}` : ultimo;
  const rutinas = cuantas === 1 ? '1 rutina' : `${cuantas} rutinas`;
  return (
    <Text style={estilos.nota}>
      {`Hay ${rutinas} que no ves porque tu gym no tiene ${lista}.`}
    </Text>
  );
}

function Tarjeta({ rutina, esMia }: { rutina: Rutina; esMia: boolean }) {
  const router = useRouter();
  const total = rutina.dias.reduce((suma, dia) => suma + dia.ejercicios.length, 0);
  const letra = esMia ? estilos.blanco : null;
  const detalle = `${rutina.nivel}, ${total} ${total === 1 ? 'ejercicio' : 'ejercicios'}`;
  const semana = diasDeLaSemana(rutina);
  // Lo que oye quien usa lector de pantalla, con los días escritos.
  const nombres = semana.filter((d) => d.toca).map((d) => d.nombre);
  const ultimo = nombres.pop();
  const dias = nombres.length > 0 ? `${nombres.join(', ')} y ${ultimo}` : ultimo;
  const enVoz = [rutina.nombre, detalle, ...(esMia ? ['Tu rutina'] : [])].join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${enVoz}. Días: ${dias}`}
      style={[estilos.tarjeta, esMia && estilos.mia]}
      onPress={() => router.push(`/cliente/rutina/${rutina.id}`)}
    >
      <View style={estilos.encabezado}>
        <Text style={[estilos.nombre, letra]}>{rutina.nombre}</Text>
        {esMia && <Text style={estilos.marca}>Tu rutina</Text>}
      </View>
      <Text style={[estilos.detalle, letra]}>{detalle}</Text>
      <Semana semana={semana} esMia={esMia} />
    </Pressable>
  );
}

type PropsSemana = { semana: ReturnType<typeof diasDeLaSemana>; esMia: boolean };

// Los siete días, con un círculo lleno en los que toca entrenar.
function Semana({ semana, esMia }: PropsSemana) {
  return (
    <View style={estilos.semana}>
      {semana.map(({ letra, toca }) => (
        <View
          key={letra}
          testID={toca ? 'dia-toca' : 'dia-libre'}
          style={[estilos.dia, toca && (esMia ? estilos.diaTocaMio : estilos.diaToca)]}
        >
          <Text
            style={[
              estilos.letraDia,
              esMia && estilos.blanco,
              toca && (esMia ? estilos.azul : estilos.blanco),
            ]}
          >
            {letra}
          </Text>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.chico },
  tarjeta: {
    padding: 18,
    gap: 12,
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  mia: { backgroundColor: colores.marca },
  encabezado: { flexDirection: 'row', justifyContent: 'space-between', gap: espacio.chico },
  marca: {
    alignSelf: 'flex-start',
    paddingHorizontal: espacio.chico,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: colores.fondo,
    fontFamily: letras.fuerte,
    fontSize: tamano.chico,
    color: colores.marca,
  },
  nombre: { flex: 1, fontFamily: letras.titulo, fontSize: 30, color: colores.tinta },
  detalle: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.tinta },
  semana: { flexDirection: 'row', gap: 6 },
  dia: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaToca: { backgroundColor: colores.marca },
  diaTocaMio: { backgroundColor: colores.fondo },
  letraDia: { fontFamily: letras.fuerte, fontSize: tamano.chico, color: colores.suave },
  blanco: { color: colores.fondo },
  azul: { color: colores.marca },
  nota: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.suave },
});
