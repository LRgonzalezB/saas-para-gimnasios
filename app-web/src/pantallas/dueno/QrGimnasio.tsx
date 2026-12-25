// El QR que el dueño imprime y pega en la entrada. Cambia aquí su tamaño.

import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { VolverAPagos } from '../../componentes/VolverAPagos';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { textoQrEntrada } from '../../dominio/contacto';
import { colores, espacio, letras, tamano } from '../../tema';

const LADO_QR = 260;

export default function QrGimnasio() {
  const { repo } = useApp();
  const pedir = useCallback(() => repo.miGimnasio(), [repo]);
  const { datos: gimnasio, error } = useCargar(pedir);

  if (!gimnasio && !error) return <Cargando />;

  return (
    <Pantalla titulo="QR de la entrada">
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {gimnasio && (
        <View style={estilos.centro}>
          <Text style={estilos.nombre}>{gimnasio.nombre}</Text>
          <QRCode value={textoQrEntrada(gimnasio.codigoQr)} size={LADO_QR} />
          {/* Para quien no pueda usar la cámara: lo escribe a mano. */}
          <Text selectable style={estilos.codigo}>
            {gimnasio.codigoQr}
          </Text>
          <Text style={estilos.texto}>Imprime este código y pégalo en la entrada</Text>
        </View>
      )}
      <VolverAPagos />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', gap: espacio.medio },
  nombre: { fontFamily: letras.titulo, fontSize: 28, color: colores.tinta, textAlign: 'center' },
  texto: {
    fontFamily: letras.fuerte,
    fontSize: tamano.normal,
    color: colores.tinta,
    textAlign: 'center',
  },
  codigo: {
    fontFamily: letras.titulo,
    fontSize: tamano.titulo,
    color: colores.tinta,
    textAlign: 'center',
  },
});
