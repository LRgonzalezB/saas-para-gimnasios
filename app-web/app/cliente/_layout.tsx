// Pantallas del cliente, con las pestañas de abajo.

import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { SoloRol } from '../../src/componentes/SoloRol';
import { colores, letras, tamano } from '../../src/tema';

type Icono = ComponentProps<typeof Ionicons>['name'];

// Cambia aquí los nombres e iconos de las pestañas (https://icons.expo.fyi).
const PESTANAS: { ruta: string; titulo: string; icono: Icono }[] = [
  { ruta: 'inicio', titulo: 'Inicio', icono: 'home' },
  { ruta: 'entrada', titulo: 'Entrada', icono: 'qr-code' },
  { ruta: 'rutinas', titulo: 'Rutinas', icono: 'barbell' },
  { ruta: 'progreso', titulo: 'Progreso', icono: 'stats-chart' },
];

// Pantallas que se abren desde otras y no tienen pestaña.
const SIN_PESTANA = ['ejercicio/[id]', 'rutina/[id]'];

export default function MarcoCliente() {
  return (
    <SoloRol rol="cliente">
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colores.marca,
          tabBarInactiveTintColor: colores.suave,
          tabBarStyle: { height: 64 }, // para que el nombre no salga cortado
          tabBarLabelStyle: { fontFamily: letras.fuerte, fontSize: tamano.chico, lineHeight: 18 },
        }}
      >
        {PESTANAS.map(({ ruta, titulo, icono }) => (
          <Tabs.Screen
            key={ruta}
            name={ruta}
            options={{
              title: titulo,
              tabBarIcon: ({ color, size }) => <Ionicons name={icono} color={color as string} size={size} />,
            }}
          />
        ))}
        {SIN_PESTANA.map((ruta) => (
          <Tabs.Screen key={ruta} name={ruta} options={{ href: null }} />
        ))}
      </Tabs>
    </SoloRol>
  );
}
