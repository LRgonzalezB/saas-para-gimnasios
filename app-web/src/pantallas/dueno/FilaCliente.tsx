// Un cliente en la lista de pagos: nombre, estado, "Pagó hoy" (o "Deshacer" si
// ya pagó hoy) y "Dar de baja". Cambia aquí sus textos.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { soles } from '../../dominio/dinero';
import { situacion } from '../../dominio/membresia';
import type { Cliente, FechaISO, Pago } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';

type Props = {
  cliente: Cliente;
  hoy: FechaISO;
  ocupado: boolean;
  pagoDeHoy?: Pago; // si ya pagó hoy no se le puede cobrar otra vez
  onPagar: () => void;
  onDeshacer: (pago: Pago) => void;
  onDarDeBaja: () => void;
};

export function FilaCliente(props: Props) {
  const { cliente, hoy, ocupado, pagoDeHoy, onPagar, onDeshacer, onDarDeBaja } = props;
  // Dar de baja saca al cliente de la lista, por eso se confirma antes.
  const [confirmando, setConfirmando] = useState(false);
  const { tipo, texto } = pagoDeHoy
    ? { tipo: 'ok' as const, texto: `Pagó hoy ${soles(pagoDeHoy.monto)}` }
    : situacion(cliente.vence, hoy);
  // Sobre el amarillo el texto va oscuro; sobre verde y rojo, blanco.
  const letra = tipo === 'aviso' ? colores.tinta : colores.fondo;

  return (
    <View testID={`cliente-${cliente.id}`} style={estilos.fila}>
      <View style={estilos.arriba}>
        <View style={estilos.datos}>
          <Text style={estilos.nombre}>{cliente.nombre}</Text>
          <View style={estilos.estadoYBaja}>
            <Text style={[estilos.estado, { backgroundColor: colores[tipo], color: letra }]}>
              {texto}
            </Text>
            {!confirmando && (
              <Pressable
                accessibilityRole="button"
                disabled={ocupado}
                onPress={() => setConfirmando(true)}
                style={estilos.baja}
              >
                <Text style={estilos.textoBaja}>Dar de baja</Text>
              </Pressable>
            )}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={ocupado}
          onPress={pagoDeHoy ? () => onDeshacer(pagoDeHoy) : onPagar}
          style={[estilos.boton, pagoDeHoy && estilos.botonDeshacer, ocupado && estilos.apagado]}
        >
          <Text style={[estilos.textoBoton, pagoDeHoy && estilos.textoDeshacer]}>
            {pagoDeHoy ? 'Deshacer' : 'Pagó hoy'}
          </Text>
        </Pressable>
      </View>
      {confirmando && (
        <>
          <Text style={estilos.nombre}>
            ¿Dar de baja a {cliente.nombre}? Ya no saldrá en tu lista.
          </Text>
          <Boton texto="Sí, dar de baja" onPress={onDarDeBaja} deshabilitado={ocupado} />
          <Boton texto="Cancelar" variante="secundario" onPress={() => setConfirmando(false)} />
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    minHeight: 76,
    paddingVertical: espacio.chico,
    gap: espacio.chico,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderColor: colores.linea,
  },
  arriba: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  datos: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 5 },
  nombre: { fontFamily: letras.fuerte, fontSize: 18, color: colores.tinta },
  estado: {
    paddingHorizontal: espacio.chico,
    paddingVertical: 2,
    borderRadius: 6,
    fontFamily: letras.fuerte,
    fontSize: 15,
  },
  // "Dar de baja" va al lado del estado. Se toca en 44 px de alto, pero los
  // márgenes negativos evitan que la fila crezca.
  estadoYBaja: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 12,
  },
  baja: { minHeight: 44, minWidth: 44, justifyContent: 'center', marginVertical: -11 },
  textoBaja: {
    fontFamily: letras.media,
    fontSize: tamano.chico,
    color: colores.suave,
    textDecorationLine: 'underline',
  },
  boton: {
    minHeight: 48,
    minWidth: 100,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: radio.boton,
    borderColor: colores.marca,
    backgroundColor: colores.marca,
  },
  botonDeshacer: { borderColor: colores.linea, backgroundColor: colores.fondo },
  apagado: { opacity: 0.5 },
  textoBoton: { fontFamily: letras.fuerte, fontSize: 16, color: colores.fondo },
  textoDeshacer: { color: colores.tinta },
});
