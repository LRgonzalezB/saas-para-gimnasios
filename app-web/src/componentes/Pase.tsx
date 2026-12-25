// El "pase" que se enseña en la puerta: verde si puede entrar, rojo si no.
// Cambia aquí sus textos.

import { StyleSheet, Text, View } from 'react-native';

import { fechaLarga } from '../dominio/fechas';
import type { ResultadoEntrada } from '../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../tema';

// Título rojo según por qué no puede entrar.
const RECHAZOS = {
  vencida: 'Mensualidad vencida',
  otro_gym: 'Este QR es de otro gimnasio',
  qr_invalido: 'Este no es el QR del gimnasio',
  suspendido: 'El servicio está suspendido',
};

function lineas(resultado: ResultadoEntrada): string[] {
  if (resultado.ok) {
    const { nombre, diasRestantes: dias, nueva } = resultado;
    return [
      nombre,
      dias === 1 ? 'Le queda 1 día' : `Le quedan ${dias} días`,
      nueva ? 'Asistencia registrada' : 'Ya registró su entrada hoy',
    ];
  }
  const { motivo, nombre, vence } = resultado;
  if (motivo !== 'vencida') return [];
  const detalle = vence ? [`Venció el ${fechaLarga(vence)}`] : [];
  return nombre ? [nombre, ...detalle] : detalle;
}

export function Pase({ resultado }: { resultado: ResultadoEntrada }) {
  const titulo = resultado.ok ? 'Puede entrar' : RECHAZOS[resultado.motivo];
  const fondo = resultado.ok ? colores.ok : colores.mal;

  return (
    <View style={[estilos.pase, { backgroundColor: fondo }]}>
      <Text style={estilos.titulo}>{titulo}</Text>
      {lineas(resultado).map((linea) => (
        <Text key={linea} style={estilos.linea}>
          {linea}
        </Text>
      ))}
    </View>
  );
}

// Sobre el verde y el rojo el texto va siempre blanco.
const estilos = StyleSheet.create({
  pase: { padding: espacio.grande, gap: espacio.chico, borderRadius: radio.tarjeta },
  titulo: { fontFamily: letras.numero, fontSize: tamano.titulo, color: colores.fondo },
  linea: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.fondo },
});
