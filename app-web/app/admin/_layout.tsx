// Pantallas del super admin: solo entra quien tiene ese rol.

import { Stack } from 'expo-router';

import { SoloRol } from '../../src/componentes/SoloRol';

export default function MarcoAdmin() {
  return (
    <SoloRol rol="superadmin">
      <Stack screenOptions={{ headerShown: false }} />
    </SoloRol>
  );
}
