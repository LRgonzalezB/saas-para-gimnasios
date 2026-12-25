// Pantalla para entrar: celular y contraseña, código de invitación o demo.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Boton } from '../componentes/Boton';
import { Campo } from '../componentes/Campo';
import { Mensaje } from '../componentes/Mensaje';
import { Pantalla } from '../componentes/Pantalla';
import { rutaDeSesion, useApp } from '../datos/ContextoApp';
import { mensajeDeError } from '../datos/errores';
import { MENSAJE_SIN_SERVIDOR } from '../datos/sinServidor';
import type { Rol } from '../dominio/tipos';

// Cambia aquí la frase de bienvenida y los botones de la demo.
const FRASE = 'Hoy toca entrenar';
const ROLES_DEMO: [Rol, string][] = [
  ['cliente', 'Cliente'],
  ['dueno', 'Dueño'],
  // Solo para F: no se la enseñes al dueño del gym.
  ['superadmin', 'Super admin (solo para ti)'],
];

export default function Login() {
  const { repo, cargando, sinServidor, entrar, usarDemo } = useApp();
  const router = useRouter();
  const [celular, setCelular] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [verDemo, setVerDemo] = useState(false);
  const ocupado = cargando || enviando;

  async function entrarConCuenta() {
    setError('');
    setEnviando(true);
    try {
      const sesion = await repo.iniciarSesion(celular, contrasena);
      entrar(sesion);
      router.replace(rutaDeSesion(sesion));
    } catch (fallo) {
      setError(mensajeDeError(fallo));
      setEnviando(false);
    }
  }

  async function entrarALaDemo(rol: Rol) {
    await usarDemo(rol);
    router.replace(rutaDeSesion({ rol, nombre: '', gimnasioId: null, clienteId: null }));
  }

  return (
    <Pantalla titulo={FRASE}>
      {sinServidor && <Mensaje tipo="info" texto={MENSAJE_SIN_SERVIDOR} />}
      <Campo etiqueta="Celular" tipo="celular" valor={celular} onCambiar={setCelular} />
      <Campo etiqueta="Contraseña" tipo="contrasena" valor={contrasena} onCambiar={setContrasena} />
      {/* Sin servidor el mensaje ya está arriba: no se repite. */}
      {error !== '' && error !== MENSAJE_SIN_SERVIDOR && <Mensaje tipo="error" texto={error} />}
      <Boton texto="Entrar" onPress={entrarConCuenta} deshabilitado={ocupado} />
      <Boton
        texto="Tengo un código"
        variante="secundario"
        onPress={() => router.push('/invitacion')}
      />
      <Boton texto="Ver demo" variante="secundario" onPress={() => setVerDemo(!verDemo)} />
      {verDemo &&
        ROLES_DEMO.map(([rol, nombre]) => (
          <Boton key={rol} texto={nombre} onPress={() => entrarALaDemo(rol)} deshabilitado={ocupado} />
        ))}
    </Pantalla>
  );
}
