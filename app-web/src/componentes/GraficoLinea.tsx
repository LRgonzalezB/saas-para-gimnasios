// Gráfico de línea con los pesos de un ejercicio. Cada punto se puede tocar para
// ver su peso; al principio está elegido el último.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

import { diaYMes, fechaCorta } from '../dominio/fechas';
import type { FechaISO } from '../dominio/tipos';
import { colores, letras, tamano } from '../tema';

type Punto = { id: string; fecha: FechaISO; kg: number };

const ALTO = 190;
const ARRIBA = 40; // altura del peso mayor
const ABAJO = 150; // altura del peso menor
const ANCHO_TOQUE = 44;
const MAXIMO = 8;
const ANCHO_ETIQUETA = 88;

// "puntos" va del más viejo al más nuevo y trae al menos uno.
export function GraficoLinea({ puntos }: { puntos: Punto[] }) {
  const [ancho, setAncho] = useState(342); // un celular de 390; luego se mide
  const [tocado, setTocado] = useState<string | null>(null); // id del registro

  // Solo los más recientes que caben con un toque cómodo.
  const caben = Math.max(1, Math.min(MAXIMO, Math.floor(ancho / ANCHO_TOQUE)));
  const visibles = puntos.slice(-caben);
  // Se recuerda el registro, no la posición: al cambiar el ancho cambia el recorte.
  const marcado = visibles.findIndex((p) => p.id === tocado);
  const elegido = marcado >= 0 ? marcado : visibles.length - 1;

  const pesos = visibles.map((p) => p.kg);
  const menor = Math.min(...pesos);
  const rango = Math.max(...pesos) - menor;
  const x = (i: number) => ((i + 0.5) * ancho) / visibles.length;
  const y = (kg: number) =>
    rango === 0 ? (ARRIBA + ABAJO) / 2 : ABAJO - ((kg - menor) / rango) * (ABAJO - ARRIBA);

  const actual = visibles[elegido];
  const primero = visibles[0];
  const izquierda = Math.max(0, Math.min(ancho - ANCHO_ETIQUETA, x(elegido) - ANCHO_ETIQUETA / 2));

  return (
    <View>
      <View
        testID="grafico"
        style={estilos.grafico}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      >
        <Svg width={ancho} height={ALTO} style={estilos.dibujo}>
          <Path
            d={`M0 40H${ancho}M0 95H${ancho}M0 150H${ancho}`}
            stroke={colores.linea}
            strokeWidth={1}
          />
          {visibles.length > 1 && (
            <Polyline
              testID="linea"
              points={visibles.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ')}
              fill="none"
              stroke={colores.marca}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          <Circle
            testID="punto"
            cx={x(elegido)}
            cy={y(actual.kg)}
            r={8}
            fill={colores.marca}
            stroke={colores.fondo}
            strokeWidth={3}
          />
        </Svg>
        <Text
          testID="peso-elegido"
          style={[estilos.etiqueta, { left: izquierda, top: y(actual.kg) - 38 }]}
        >
          {actual.kg} kg
        </Text>
        {/* Una columna invisible por punto, encima del dibujo, para tocarlo. */}
        <View style={estilos.columnas}>
          {visibles.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`${diaYMes(p.fecha)}: ${p.kg} kilos`}
              accessibilityState={{ selected: i === elegido }}
              onPress={() => setTocado(p.id)}
              style={estilos.columna}
            />
          ))}
        </View>
      </View>
      <View style={estilos.fechas}>
        <Text style={estilos.fecha}>{`${fechaCorta(primero.fecha)}, ${primero.kg} kg`}</Text>
        {visibles.length > 1 && (
          <Text style={estilos.fecha}>{fechaCorta(visibles[visibles.length - 1].fecha)}</Text>
        )}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grafico: { height: ALTO },
  dibujo: { position: 'absolute', left: 0, top: 0 },
  etiqueta: {
    position: 'absolute',
    width: ANCHO_ETIQUETA,
    textAlign: 'center',
    fontFamily: letras.fuerte,
    fontSize: tamano.normal,
    color: colores.tinta,
  },
  columnas: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row' },
  columna: { flex: 1 },
  fechas: { flexDirection: 'row', justifyContent: 'space-between' },
  fecha: { fontFamily: letras.normal, fontSize: tamano.chico, color: colores.suave },
});
