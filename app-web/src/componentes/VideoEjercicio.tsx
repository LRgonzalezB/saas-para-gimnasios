// Video de un ejercicio: se ve como un GIF (solo, en bucle, sin sonido y sin
// botones). Si todavía no hay video, muestra un recuadro de aviso.

import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colores, espacio, letras, radio, tamano } from '../tema';

export function VideoEjercicio({ url }: { url: string | null }) {
  if (url) return <Reproductor url={url} />;
  return (
    <View style={[estilos.marco, estilos.vacio]}>
      <Text style={estilos.texto}>Aquí irá el video de este ejercicio</Text>
    </View>
  );
}

// Va aparte porque el reproductor solo se puede crear cuando hay video.
function Reproductor({ url }: { url: string }) {
  const reproductor = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true; // el navegador solo deja empezar solo si no suena
  });
  // En la web hay que dar "play" cuando el video ya está en pantalla.
  useEffect(() => reproductor.play(), [reproductor]);
  // playsInline: sin esto el iPhone lo abre a pantalla completa.
  return (
    <VideoView player={reproductor} style={estilos.marco} nativeControls={false} playsInline />
  );
}

const estilos = StyleSheet.create({
  marco: { width: '100%', aspectRatio: 16 / 9, borderRadius: radio.tarjeta },
  vacio: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: espacio.medio,
    backgroundColor: colores.panel,
  },
  texto: {
    fontFamily: letras.media,
    fontSize: tamano.normal,
    color: colores.suave,
    textAlign: 'center',
  },
});
