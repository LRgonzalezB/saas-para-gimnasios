// Marco común de todas las pantallas: carga las letras, comparte la sesión y
// centra el contenido en pantallas grandes.

import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed/700Bold';
import { BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Cargando } from '../src/componentes/Cargando';
import { ProveedorApp } from '../src/datos/ContextoApp';
import { anchoMaximo, colores } from '../src/tema';

export default function Marco() {
  const [listas, fallo] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
  });
  // Si las letras fallan, la app sigue con las del celular.
  if (!listas && !fallo) return <Cargando />;

  return (
    <ProveedorApp>
      <View style={estilos.fondo}>
        <View style={estilos.columna}>
          <Stack screenOptions={{ headerShown: false }} />
        </View>
      </View>
    </ProveedorApp>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, alignItems: 'center', backgroundColor: colores.fondo },
  columna: { flex: 1, width: '100%', maxWidth: anchoMaximo },
});
