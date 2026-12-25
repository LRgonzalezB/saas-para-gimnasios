// Casilla con lupa para buscar un cliente por su nombre.

import { StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colores, letras, radio } from '../../tema';

type Props = { valor: string; onCambiar: (texto: string) => void };

export function Buscador({ valor, onCambiar }: Props) {
  return (
    <View style={estilos.caja}>
      <Svg
        width={24}
        height={24}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colores.suave}
        strokeWidth={2}
        strokeLinecap="round"
      >
        <Circle cx={11} cy={11} r={6} />
        <Path d="M20 20l-4.5-4.5" />
      </Svg>
      <TextInput
        accessibilityLabel="Buscar cliente"
        placeholder="Buscar cliente"
        placeholderTextColor={colores.suave}
        value={valor}
        onChangeText={onCambiar}
        autoCorrect={false}
        style={estilos.casilla}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
  },
  casilla: {
    flex: 1,
    minWidth: 0,
    height: 44,
    fontFamily: letras.normal,
    fontSize: 17,
    color: colores.tinta,
  },
});
