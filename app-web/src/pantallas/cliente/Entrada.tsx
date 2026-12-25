// Entrada al gym: el cliente escanea el QR de la puerta (o escribe el código
// que está debajo) y le sale el pase verde o rojo.

import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Boton } from '../../componentes/Boton';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { Pase } from '../../componentes/Pase';
import { PREFIJO_QR } from '../../config';
import { useApp } from '../../datos/ContextoApp';
import { ErrorApp } from '../../datos/errores';
import { useAvisarError } from '../../datos/useCargar';
import { codigoEscrito } from '../../dominio/contacto';
import type { ResultadoEntrada } from '../../dominio/tipos';
import { altoBoton, colores, espacio, letras, radio, tamano } from '../../tema';

export default function Entrada() {
  const router = useRouter();
  const entrada = useEntrada();
  const { resultado, error, enfocada, otraVez } = entrada;

  if (resultado) {
    return (
      <Pantalla titulo="Entrada">
        <Pase resultado={resultado} />
        <Boton texto="Escanear otra vez" onPress={otraVez} />
      </Pantalla>
    );
  }

  return (
    <ScrollView
      style={estilos.fondo}
      contentContainerStyle={estilos.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <View style={estilos.cabecera}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={() => router.replace('/cliente/inicio')}
          style={estilos.cerrar}
        >
          <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
            <Path d="M6 6l12 12M18 6L6 18" stroke={colores.fondo} strokeWidth={2} strokeLinecap="round" />
          </Svg>
        </Pressable>
        <Text accessibilityRole="header" style={estilos.titulo}>
          Apunta al QR de la puerta
        </Text>
        <Text style={estilos.subtitulo}>Se marca solo, no tienes que tocar nada.</Text>
      </View>
      <View style={estilos.centro}>
        {/* Al cambiar de pestaña se quita la cámara para que se apague. */}
        {enfocada && <Camara onLeer={entrada.escanear} />}
      </View>
      <View style={estilos.panel}>
        {error !== '' && (
          <>
            <Mensaje tipo="error" texto={error} />
            <Boton texto="Escanear otra vez" variante="secundario" onPress={otraVez} />
          </>
        )}
        <CodigoEscrito onEnviar={entrada.escribir} enviando={entrada.enviando} />
      </View>
    </ScrollView>
  );
}

// Todo lo que pasa al leer o escribir un código.
function useEntrada() {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [resultado, setResultado] = useState<ResultadoEntrada | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enfocada, setEnfocada] = useState(true);
  // Se usan "ref" porque la cámara lee muchas veces seguidas y, en la web,
  // sigue llamando a la primera función que recibió.
  const yaEscaneo = useRef(false);
  const ocupado = useRef(false);
  const turno = useRef(0); // para ignorar respuestas que llegan tarde

  const otraVez = useCallback(() => {
    turno.current += 1;
    yaEscaneo.current = false;
    ocupado.current = false;
    setResultado(null);
    setError('');
    setEnviando(false);
  }, []);

  // Cada vez que se abre la pestaña empieza de nuevo.
  useFocusEffect(
    useCallback(() => {
      otraVez();
      setEnfocada(true);
      return () => setEnfocada(false);
    }, [otraVez]),
  );

  // "traducir" permite cambiar la respuesta antes de mostrarla.
  async function registrar(textoQr: string, traducir = (r: ResultadoEntrada) => r) {
    if (ocupado.current) return;
    ocupado.current = true;
    const miTurno = turno.current;
    setEnviando(true);
    setError('');
    try {
      const respuesta = traducir(await repo.registrarEntrada(textoQr));
      if (miTurno !== turno.current) return;
      if (!respuesta.ok && respuesta.motivo === 'suspendido') {
        avisar(new ErrorApp('suspendido', 'El servicio está suspendido'));
      } else {
        setResultado(respuesta);
      }
    } catch (fallo) {
      if (miTurno === turno.current) setError(avisar(fallo));
    }
    if (miTurno !== turno.current) return;
    ocupado.current = false;
    setEnviando(false);
  }

  // Solo se atiende el primer código que ve la cámara.
  function escanear(textoQr: string) {
    if (yaEscaneo.current) return;
    yaEscaneo.current = true;
    registrar(textoQr);
  }

  // Vale el texto completo del QR o solo el código que está debajo.
  function escribir(texto: string) {
    if (texto.trim() === '') return;
    // Un código que no coincide está mal escrito, no es "de otro gym". Si se
    // pegó el texto completo del QR, se deja la respuesta tal cual.
    const pegado = texto.trim().toLowerCase().startsWith(PREFIJO_QR);
    registrar(codigoEscrito(texto), pegado ? undefined : (r) =>
      !r.ok && r.motivo === 'otro_gym' ? { ok: false, motivo: 'qr_invalido' } : r,
    );
  }

  return { resultado, error, enviando, enfocada, escanear, escribir, otraVez };
}

// El recuadro de la cámara, o la explicación de por qué no se ve.
function Camara({ onLeer }: { onLeer: (textoQr: string) => void }) {
  const [permiso, pedirPermiso] = useCameraPermissions();
  const [fallo, setFallo] = useState(false);

  if (!permiso) return null; // todavía se está preguntando
  if (fallo) {
    return (
      <Mensaje
        tipo="info"
        texto="No se pudo abrir la cámara. Escribe el código que está debajo del QR."
      />
    );
  }
  if (!permiso.granted) {
    return (
      <View style={estilos.sinPermiso}>
        <Mensaje tipo="info" texto="Sin permiso para usar la cámara" />
        <Boton texto="Dar permiso" onPress={pedirPermiso} />
      </View>
    );
  }
  return (
    <View style={estilos.marco}>
      <View style={estilos.visor}>
        <CameraView
          style={estilos.camara}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onLeer(data)}
          onMountError={() => setFallo(true)}
        />
      </View>
      {/* Las cuatro esquinas blancas que marcan dónde poner el QR. */}
      {ESQUINAS.map((esquina, i) => (
        <View key={i} pointerEvents="none" style={[estilos.esquina, esquina]} />
      ))}
    </View>
  );
}

type PropsCodigo = { onEnviar: (texto: string) => void; enviando: boolean };

const PREGUNTA = '¿No lo lee? Escribe el código que está debajo del QR';

function CodigoEscrito({ onEnviar, enviando }: PropsCodigo) {
  const [texto, setTexto] = useState('');
  return (
    <>
      <Text style={estilos.pregunta}>{PREGUNTA}</Text>
      <View style={estilos.fila}>
        <TextInput
          accessibilityLabel={PREGUNTA}
          placeholder="Código"
          placeholderTextColor={colores.suave}
          autoCapitalize="none"
          autoCorrect={false}
          value={texto}
          onChangeText={setTexto}
          onSubmitEditing={() => onEnviar(texto)}
          style={estilos.casilla}
        />
        <View style={estilos.entrar}>
          <Boton texto="Entrar" deshabilitado={enviando} onPress={() => onEnviar(texto)} />
        </View>
      </View>
    </>
  );
}

const LADO_MARCO = 270;
const LADO_ESQUINA = 44;
const GROSOR = 5;

// Cada esquina dibuja solo los dos bordes que le tocan.
const ESQUINAS = [
  { left: 0, top: 0, borderLeftWidth: GROSOR, borderTopWidth: GROSOR, borderTopLeftRadius: 16 },
  { right: 0, top: 0, borderRightWidth: GROSOR, borderTopWidth: GROSOR, borderTopRightRadius: 16 },
  { left: 0, bottom: 0, borderLeftWidth: GROSOR, borderBottomWidth: GROSOR, borderBottomLeftRadius: 16 },
  { right: 0, bottom: 0, borderRightWidth: GROSOR, borderBottomWidth: GROSOR, borderBottomRightRadius: 16 },
];

const estilos = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colores.tinta },
  contenido: { flexGrow: 1 },
  cabecera: { paddingTop: 20, paddingHorizontal: 20, gap: 10 },
  // El margen negativo alinea la "X" con el texto sin achicar lo que se toca.
  cerrar: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  titulo: {
    fontFamily: letras.titulo,
    fontSize: tamano.titulo,
    lineHeight: tamano.titulo,
    color: colores.fondo,
  },
  subtitulo: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.fondo },
  centro: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  sinPermiso: { alignSelf: 'stretch', gap: espacio.chico },
  marco: { width: '100%', maxWidth: LADO_MARCO, aspectRatio: 1, padding: 14 },
  visor: { flex: 1, overflow: 'hidden', borderRadius: radio.boton },
  camara: { flex: 1 },
  esquina: {
    position: 'absolute',
    width: LADO_ESQUINA,
    height: LADO_ESQUINA,
    borderColor: colores.fondo,
  },
  panel: {
    backgroundColor: colores.fondo,
    borderTopLeftRadius: radio.tarjeta,
    borderTopRightRadius: radio.tarjeta,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 14,
  },
  pregunta: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  fila: { flexDirection: 'row', gap: 10 },
  casilla: {
    flex: 1,
    minWidth: 0,
    height: altoBoton,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
    fontFamily: letras.normal,
    fontSize: 18,
    color: colores.tinta,
    backgroundColor: colores.fondo,
  },
  entrar: { width: 118 },
});
