// Tarjeta grande con el estado de la mensualidad: verde al día, amarilla si
// vence pronto y roja si ya venció. Cambia aquí sus textos.

import { StyleSheet, Text, View } from 'react-native';

import { fechaLarga } from '../dominio/fechas';
import { diasRestantes, situacion } from '../dominio/membresia';
import type { FechaISO } from '../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../tema';

export function TarjetaEstado({ vence, hoy }: { vence: FechaISO; hoy: FechaISO }) {
  const { tipo } = situacion(vence, hoy);
  const quedan = diasRestantes(vence, hoy);
  const dias = Math.abs(quedan);
  const unDia = dias === 1;

  const titulo = quedan < 0 ? 'Tu mensualidad venció' : 'Mensualidad activa';
  const detalle =
    quedan < 0
      ? `${unDia ? 'día' : 'días'} de atraso · venció el ${fechaLarga(vence)}`
      : `${unDia ? 'día restante' : 'días restantes'} · próximo pago el ${fechaLarga(vence)}`;
  // Sobre el amarillo el texto va oscuro; sobre verde y rojo, blanco.
  const color = { color: tipo === 'aviso' ? colores.tinta : colores.fondo };

  return (
    <View style={[estilos.tarjeta, { backgroundColor: colores[tipo] }]}>
      <Text style={[estilos.titulo, color]}>{titulo}</Text>
      <Text style={[estilos.numero, color]}>{dias}</Text>
      <Text style={[estilos.detalle, color]}>{detalle}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { padding: espacio.grande, borderRadius: radio.tarjeta },
  titulo: { fontFamily: letras.fuerte, fontSize: tamano.normal },
  numero: { fontFamily: letras.numero, fontSize: tamano.portada },
  detalle: { fontFamily: letras.media, fontSize: tamano.normal },
});
