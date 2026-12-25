// Botón "Volver" de las pantallas del dueño: regresa a la de pagos.
// Con "flecha" es solo una flecha arriba a la izquierda, sin texto.

import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colores } from '../tema';
import { Boton } from './Boton';

export function VolverAPagos({ flecha = false }: { flecha?: boolean }) {
  const router = useRouter();

  function volver() {
    // Si se abrió la dirección directamente no hay a dónde "volver".
    if (router.canGoBack()) router.back();
    else router.replace('/dueno');
  }

  if (!flecha) return <Boton texto="Volver" variante="secundario" onPress={volver} />;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      onPress={volver}
      style={estilos.flecha}
    >
      <Svg
        width={26}
        height={26}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colores.tinta}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M15 5l-7 7 7 7" />
      </Svg>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  flecha: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
