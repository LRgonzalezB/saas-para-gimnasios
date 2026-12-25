// Super admin: alta de un gimnasio. Crea el código de invitación del dueño y lo
// manda por WhatsApp. Cambia aquí sus textos.

import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { ErrorApp } from '../../datos/errores';
import { useAvisarError } from '../../datos/useCargar';
import { enlaceWhatsApp, normalizarCelular } from '../../dominio/contacto';
import { colores, letras, tamano } from '../../tema';

// Sin conexión no se sabe si el gym llegó a crearse.
const SIN_CONFIRMAR =
  'No se pudo confirmar. Revisa la lista de gimnasios antes de volver a intentarlo.';

type Creado = { nombre: string; codigo: string; enlace: string };

// Convierte "80", "80.50" u "80,50" en número. Devuelve null si no es mayor que 0.
function leerMonto(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const monto = Number(limpio);
  return monto > 0 ? monto : null;
}

export default function NuevoGimnasio() {
  const { repo } = useApp();
  const router = useRouter();
  const avisar = useAvisarError();
  const [nombre, setNombre] = useState('');
  const [mensualidad, setMensualidad] = useState('');
  const [cuota, setCuota] = useState('');
  const [celular, setCelular] = useState('');
  const [creado, setCreado] = useState<Creado | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Frena un doble toque antes de que la pantalla alcance a apagar el botón.
  const enCurso = useRef(false);

  async function crear() {
    setError('');
    const campos = [nombre, mensualidad, cuota, celular];
    if (campos.some((c) => !c.trim())) return setError('Completa todos los campos');
    const montoCliente = leerMonto(mensualidad);
    const montoCuota = leerMonto(cuota);
    if (montoCliente === null || montoCuota === null) {
      return setError('La mensualidad y la cuota deben ser números mayores que 0');
    }
    const numero = normalizarCelular(celular);
    if (!numero) return setError('Celular no válido');

    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    try {
      const { gimnasio, invitacion } = await repo.crearGimnasio({
        nombre: nombre.trim(),
        mensualidad: montoCliente,
        cuotaSaas: montoCuota,
        celularDueno: numero,
      });
      const { codigo } = invitacion;
      const enlace = enlaceWhatsApp(numero, codigo, gimnasio.nombre);
      setCreado({ nombre: gimnasio.nombre, codigo, enlace });
    } catch (fallo) {
      const sinRed = fallo instanceof ErrorApp && fallo.codigo === 'red';
      setError(sinRed ? SIN_CONFIRMAR : avisar(fallo));
    }
    enCurso.current = false;
    setEnviando(false);
  }

  function enviar(enlace: string) {
    setError('');
    Linking.openURL(enlace).catch(() =>
      setError('No se pudo abrir WhatsApp. Pásale el código tú.'),
    );
  }

  function otro() {
    setNombre('');
    setMensualidad('');
    setCuota('');
    setCelular('');
    setCreado(null);
    setError('');
  }

  function volver() {
    // Si se abrió la dirección directamente no hay a dónde "volver".
    if (router.canGoBack()) router.back();
    else router.replace('/admin');
  }

  return (
    <Pantalla titulo="Nuevo gimnasio">
      {creado ? (
        <>
          <Text style={estilos.texto}>Código para el dueño de {creado.nombre}</Text>
          <Text selectable style={estilos.codigo}>
            {creado.codigo}
          </Text>
          <Boton texto="Enviar por WhatsApp" onPress={() => enviar(creado.enlace)} />
          <Boton texto="Crear otro gimnasio" variante="secundario" onPress={otro} />
        </>
      ) : (
        <>
          <Campo etiqueta="Nombre del gimnasio" valor={nombre} onCambiar={setNombre} />
          <Campo
            etiqueta="Mensualidad de cada cliente (S/)"
            tipo="numero"
            valor={mensualidad}
            onCambiar={setMensualidad}
          />
          <Campo
            etiqueta="Cuota que te paga al mes (S/)"
            tipo="numero"
            valor={cuota}
            onCambiar={setCuota}
          />
          <Campo etiqueta="Celular del dueño" tipo="celular" valor={celular} onCambiar={setCelular} />
          <Boton texto="Crear gimnasio" onPress={crear} deshabilitado={enviando} />
        </>
      )}
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <Boton texto="Volver" variante="secundario" onPress={volver} deshabilitado={enviando} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  codigo: { fontFamily: letras.numero, fontSize: tamano.portada, color: colores.tinta },
});
