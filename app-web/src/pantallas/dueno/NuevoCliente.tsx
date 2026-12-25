// Alta de un cliente: el dueño crea un código de invitación y lo manda por
// WhatsApp. Cambia aquí sus textos (el del mensaje está en dominio/contacto.ts).

import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { VolverAPagos } from '../../componentes/VolverAPagos';
import { useApp } from '../../datos/ContextoApp';
import { useAvisarError } from '../../datos/useCargar';
import { enlaceWhatsApp, normalizarCelular } from '../../dominio/contacto';
import { colores, letras, tamano } from '../../tema';

type Creada = { nombre: string; codigo: string; enlace: string };

export default function NuevoCliente() {
  const { repo } = useApp();
  const avisar = useAvisarError();
  const [nombre, setNombre] = useState('');
  const [celular, setCelular] = useState('');
  const [creada, setCreada] = useState<Creada | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Frena un doble toque antes de que la pantalla alcance a apagar el botón.
  const enCurso = useRef(false);

  async function crear() {
    setError('');
    const numero = normalizarCelular(celular);
    if (!nombre.trim()) return setError('Escribe el nombre del cliente');
    if (!numero) return setError('Celular no válido');

    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    try {
      // Primero el gym: si falla, no queda un código creado que nadie vio.
      const gimnasio = await repo.miGimnasio();
      const { codigo } = await repo.invitarCliente(nombre, numero);
      const enlace = enlaceWhatsApp(numero, codigo, gimnasio.nombre);
      setCreada({ nombre: nombre.trim(), codigo, enlace });
    } catch (fallo) {
      setError(avisar(fallo));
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
    setCelular('');
    setCreada(null);
    setError('');
  }

  return (
    <Pantalla titulo="Nuevo cliente">
      {creada ? (
        <>
          <Text style={estilos.texto}>Código para {creada.nombre}</Text>
          <Text selectable style={estilos.codigo}>
            {creada.codigo}
          </Text>
          <Boton texto="Enviar por WhatsApp" onPress={() => enviar(creada.enlace)} />
          <Boton texto="Invitar a otro" variante="secundario" onPress={otro} />
        </>
      ) : (
        <>
          <Campo etiqueta="Nombre" valor={nombre} onCambiar={setNombre} />
          <Campo etiqueta="Celular" tipo="celular" valor={celular} onCambiar={setCelular} />
          <Boton texto="Crear invitación" onPress={crear} deshabilitado={enviando} />
        </>
      )}
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <VolverAPagos />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  codigo: { fontFamily: letras.numero, fontSize: tamano.portada, color: colores.tinta },
});
