// Super admin: subir el video de un ejercicio, para todos los gyms o para uno.
// Cambia aquí sus textos.

import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { VideoEjercicio } from '../../componentes/VideoEjercicio';
import { useApp } from '../../datos/ContextoApp';
import { elegirArchivo } from '../../datos/elegirArchivo';
import { useAvisarError, useCargar } from '../../datos/useCargar';
import type { Ejercicio, Gimnasio } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';

export default function SubirVideo() {
  const { repo } = useApp();
  const router = useRouter();
  const pedir = useCallback(() => Promise.all([repo.ejerciciosTodos(), repo.gimnasios()]), [repo]);
  const { datos, error } = useCargar(pedir);

  if (!datos && !error) return <Cargando />;

  function volver() {
    if (router.canGoBack()) router.back();
    else router.replace('/admin');
  }

  return (
    <Pantalla>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver"
        onPress={volver}
        style={estilos.volver}
      >
        <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
          <Path
            d="M15 5l-7 7 7 7"
            stroke={colores.tinta}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
      <Text accessibilityRole="header" style={estilos.titulo}>
        Subir video
      </Text>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {datos && <Formulario ejercicios={datos[0]} gimnasios={datos[1]} />}
    </Pantalla>
  );
}

function Formulario({ ejercicios, gimnasios }: { ejercicios: Ejercicio[]; gimnasios: Gimnasio[] }) {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [ejercicioId, setEjercicioId] = useState(ejercicios[0]?.id ?? '');
  const [soloUno, setSoloUno] = useState(false);
  const [gimnasioId, setGimnasioId] = useState<string | null>(null);
  const [viendo, setViendo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  // Frena un doble toque antes de que la pantalla alcance a apagar el botón.
  const enCurso = useRef(false);

  // El gym al que va el video (null = todos).
  const destino = soloUno ? gimnasioId : null;
  const faltaGym = soloUno && !gimnasioId;

  const pedir = useCallback(async () => {
    const comunes = await repo.videos(null);
    const propios = destino ? await repo.videos(destino) : {};
    return { destino, comunes, propios };
  }, [repo, destino]);
  const { datos, error: errorVideos, setDatos } = useCargar(pedir);
  // Mientras llegan los del gym recién elegido no se usan los de antes.
  const videos = datos && datos.destino === destino ? datos : null;

  const nombre = ejercicios.find((e) => e.id === ejercicioId)?.nombre ?? '';
  const gym = gimnasios.find((g) => g.id === gimnasioId);
  const delAlcance = destino ? videos?.propios : videos?.comunes;
  const publicado = !faltaGym && Boolean(delAlcance?.[ejercicioId]);
  // Lo que ve el cliente: el video de su gym y, si no hay, el común.
  const urlCliente = videos?.propios[ejercicioId] ?? videos?.comunes[ejercicioId] ?? null;

  function cambiar(accion: () => void) {
    accion();
    setError('');
    setViendo(false);
  }

  async function subir() {
    if (enCurso.current) return;
    setError('');
    // El selector se abre antes de apagar los botones: si se cierra sin elegir,
    // algunos navegadores no avisan.
    const archivo = await elegirArchivo();
    if (!archivo || enCurso.current) return;
    enCurso.current = true;
    setSubiendo(true);
    try {
      await repo.subirVideo(ejercicioId, archivo, destino);
    } catch (fallo) {
      setError(avisar(fallo));
    }
    // Se vuelve a pedir aunque haya fallado: puede que solo se perdiera la respuesta.
    await pedir()
      .then(setDatos)
      .catch((fallo) => setError(avisar(fallo)));
    enCurso.current = false;
    setSubiendo(false);
  }

  return (
    <>
      <Selector
        etiqueta="Ejercicio"
        opciones={ejercicios}
        elegido={ejercicioId}
        onElegir={(id) => cambiar(() => setEjercicioId(id))}
        deshabilitado={subiendo}
      />

      <View style={estilos.bloque}>
        <Text style={estilos.etiqueta}>Quién lo ve</Text>
        <View style={estilos.alcances}>
          {[false, true].map((uno) => (
            <Pressable
              key={String(uno)}
              accessibilityRole="button"
              aria-pressed={soloUno === uno}
              disabled={subiendo}
              onPress={() => cambiar(() => setSoloUno(uno))}
              style={[estilos.alcance, soloUno === uno && estilos.elegido]}
            >
              <Text style={[estilos.textoAlcance, soloUno === uno && estilos.textoElegido]}>
                {uno ? 'Solo un gym' : 'Todos los gyms'}
              </Text>
            </Pressable>
          ))}
        </View>
        {soloUno &&
          gimnasios.map((g) => (
            <Pressable
              key={g.id}
              accessibilityRole="radio"
              accessibilityLabel={g.nombre}
              aria-checked={g.id === gimnasioId}
              disabled={subiendo}
              onPress={() => cambiar(() => setGimnasioId(g.id))}
              style={[estilos.opcion, g.id === gimnasioId && estilos.elegido]}
            >
              <Text style={[estilos.textoOpcion, g.id === gimnasioId && estilos.textoElegido]}>
                {g.nombre}
              </Text>
            </Pressable>
          ))}
        <Text style={estilos.ayuda}>
          {!soloUno
            ? 'Sale en todos los gimnasios.'
            : gym
              ? `Sale solo en ${gym.nombre}, con su máquina.`
              : 'Elige el gimnasio.'}
        </Text>
      </View>

      <View style={estilos.estado}>
        <Barra />
        <Text style={estilos.textoEstado}>
          {publicado ? 'Video publicado' : 'Este ejercicio no tiene video'}
        </Text>
        <Text style={estilos.detalle}>
          {publicado
            ? `Tus clientes ya lo ven en ${nombre}.`
            : 'Graba de 10 a 20 segundos, sin sonido.'}
        </Text>
      </View>

      {errorVideos !== '' && <Mensaje tipo="error" texto={errorVideos} />}
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <Boton
        texto={subiendo ? 'Subiendo…' : publicado ? 'Cambiar video' : 'Grabar o elegir video'}
        onPress={() => void subir()}
        deshabilitado={subiendo || faltaGym || !videos}
      />
      <Boton
        texto="Ver como cliente"
        variante="secundario"
        onPress={() => setViendo(!viendo)}
        deshabilitado={faltaGym || !videos}
      />
      {viendo && <VideoEjercicio url={urlCliente} />}
    </>
  );
}

// Lista desplegable: un recuadro con lo elegido; al tocarlo salen las opciones.
function Selector(props: {
  etiqueta: string;
  opciones: { id: string; nombre: string }[];
  elegido: string;
  onElegir: (id: string) => void;
  deshabilitado: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const actual = props.opciones.find((o) => o.id === props.elegido);
  return (
    <View style={estilos.bloque}>
      <Text style={estilos.etiqueta}>{props.etiqueta}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.etiqueta}
        aria-expanded={abierto}
        disabled={props.deshabilitado}
        onPress={() => setAbierto(!abierto)}
        style={estilos.selector}
      >
        <Text style={estilos.textoOpcion}>{actual?.nombre}</Text>
        <Text style={estilos.textoOpcion}>{abierto ? '▴' : '▾'}</Text>
      </Pressable>
      {abierto &&
        props.opciones.map((o) => (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            accessibilityLabel={o.nombre}
            onPress={() => {
              setAbierto(false);
              props.onElegir(o.id);
            }}
            style={[estilos.opcion, o.id === props.elegido && estilos.elegido]}
          >
            <Text style={[estilos.textoOpcion, o.id === props.elegido && estilos.textoElegido]}>
              {o.nombre}
            </Text>
          </Pressable>
        ))}
    </View>
  );
}

// El dibujo de la barra con discos.
function Barra() {
  return (
    <Svg width="100%" height={110} viewBox="0 0 350 150" aria-hidden>
      <Rect x={20} y={71} width={310} height={8} rx={4} fill="#A9B2C6" />
      <Rect x={62} y={22} width={20} height={106} rx={6} fill={colores.marca} />
      <Rect x={86} y={42} width={14} height={66} rx={5} fill={colores.aviso} />
      <Rect x={268} y={22} width={20} height={106} rx={6} fill={colores.marca} />
      <Rect x={250} y={42} width={14} height={66} rx={5} fill={colores.aviso} />
    </Svg>
  );
}

const estilos = StyleSheet.create({
  volver: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { fontFamily: letras.titulo, fontSize: tamano.titulo, color: colores.tinta },
  bloque: { gap: espacio.chico },
  etiqueta: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  selector: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espacio.medio,
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
  },
  opcion: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: espacio.medio,
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
  },
  textoOpcion: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.tinta },
  alcances: { flexDirection: 'row', gap: espacio.chico },
  alcance: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
  },
  elegido: { borderColor: colores.marca, backgroundColor: colores.marca },
  textoAlcance: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  textoElegido: { color: colores.fondo },
  ayuda: { fontFamily: letras.normal, fontSize: tamano.chico, color: colores.suave },
  estado: {
    minHeight: 250,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espacio.chico,
    padding: espacio.medio,
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  textoEstado: {
    fontFamily: letras.fuerte,
    fontSize: tamano.normal,
    color: colores.tinta,
    textAlign: 'center',
  },
  detalle: {
    fontFamily: letras.normal,
    fontSize: tamano.normal,
    color: colores.suave,
    textAlign: 'center',
  },
});
