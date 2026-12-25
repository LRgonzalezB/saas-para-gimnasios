// Los tres contadores de la pantalla de pagos. Al tocar uno se ve su lista.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { agruparClientes } from '../../dominio/membresia';
import { colores, letras } from '../../tema';

export type Grupo = keyof ReturnType<typeof agruparClientes>;

// Cambia aquí los nombres de los grupos. Sobre el amarillo el texto va oscuro.
const GRUPOS: { grupo: Grupo; nombre: string; fondo: string; letra: string }[] = [
  { grupo: 'vencidos', nombre: 'Vencidos', fondo: colores.mal, letra: colores.fondo },
  { grupo: 'porVencer', nombre: 'Vencen esta semana', fondo: colores.aviso, letra: colores.tinta },
  { grupo: 'alDia', nombre: 'Al día', fondo: colores.ok, letra: colores.fondo },
];

type Props = {
  grupos: ReturnType<typeof agruparClientes>;
  elegido: Grupo | null;
  onElegir: (grupo: Grupo) => void;
};

// "elegido" es null al buscar: no hay ningún grupo marcado.
export function Grupos({ grupos, elegido, onElegir }: Props) {
  return (
    <View style={estilos.fila}>
      {GRUPOS.map(({ grupo, nombre, fondo, letra }) => (
        <Pressable
          key={grupo}
          accessibilityRole="button"
          accessibilityState={{ selected: grupo === elegido }}
          onPress={() => onElegir(grupo)}
          // El elegido lleva un aro oscuro.
          style={[estilos.grupo, { backgroundColor: fondo }, grupo === elegido && estilos.aro]}
        >
          <Text style={[estilos.numero, { color: letra }]}>{grupos[grupo].length}</Text>
          <Text style={[estilos.nombre, { color: letra }]}>{nombre}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: 10 },
  grupo: {
    flex: 1,
    minWidth: 0,
    minHeight: 92,
    padding: 12,
    gap: 6,
    alignItems: 'flex-start',
    borderRadius: 12,
  },
  aro: { boxShadow: `0 0 0 3px ${colores.fondo}, 0 0 0 6px ${colores.tinta}` },
  nombre: { fontFamily: letras.fuerte, fontSize: 15, lineHeight: 17 },
  numero: { fontFamily: letras.numero, fontSize: 44, lineHeight: 44 },
});
