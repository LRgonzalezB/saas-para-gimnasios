// Rueda de espera mientras se carga algo.

import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colores } from '../tema';

export function Cargando() {
  return (
    <View style={estilos.centro}>
      <ActivityIndicator size="large" color={colores.marca} />
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
