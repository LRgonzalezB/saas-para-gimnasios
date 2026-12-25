// Parte de arriba de la pantalla de pagos: logo y nombre del gym, cuánto te
// deben, la fecha de hoy y el enlace al historial. Cambia aquí sus textos.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { soles } from '../../dominio/dinero';
import { fechaTitulo } from '../../dominio/fechas';
import type { FechaISO } from '../../dominio/tipos';
import { colores, espacio, letras } from '../../tema';

type Props = { gimnasio: string; deuda: number; hoy: FechaISO; onVerPagos: () => void };

export function Encabezado({ gimnasio, deuda, hoy, onVerPagos }: Props) {
  return (
    <View style={estilos.encabezado}>
      <View style={estilos.marca}>
        <Logo />
        <Text style={estilos.gimnasio}>{gimnasio}</Text>
      </View>
      <View>
        <Text accessibilityRole="header" style={estilos.deuda}>{`Te deben ${soles(deuda)}`}</Text>
        <View style={estilos.fila}>
          <Text style={estilos.fecha}>{fechaTitulo(hoy)}</Text>
          <Pressable accessibilityRole="link" onPress={onVerPagos} style={estilos.enlace}>
            <Text style={estilos.textoEnlace}>Ver pagos</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// El disco de pesas del diseño.
function Logo() {
  return (
    <Svg width={32} height={32} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={49} fill={colores.marca} />
      <Circle cx={50} cy={50} r={36} fill="none" stroke={colores.fondo} strokeWidth={3} />
      <Circle cx={50} cy={50} r={15} fill={colores.fondo} />
      <Circle cx={50} cy={50} r={6} fill={colores.marca} />
    </Svg>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacio.medio },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gimnasio: { flexShrink: 1, fontFamily: letras.titulo, fontSize: 24, color: colores.marca },
  deuda: { fontFamily: letras.titulo, fontSize: 44, color: colores.tinta },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fecha: { fontFamily: letras.normal, fontSize: 16, color: colores.suave },
  enlace: { minHeight: 44, justifyContent: 'center' },
  textoEnlace: { fontFamily: letras.fuerte, fontSize: 16, color: colores.marca },
});
