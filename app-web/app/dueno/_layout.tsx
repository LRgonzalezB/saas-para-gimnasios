// Pantallas del dueño: solo entra quien tiene ese rol.

import { Stack } from 'expo-router';

import { SoloRol } from '../../src/componentes/SoloRol';

export default function MarcoDueno() {
  return (
    <SoloRol rol="dueno">
      <Stack screenOptions={{ headerShown: false }} />
    </SoloRol>
  );
}
