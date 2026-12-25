// Pantalla para crear la cuenta con el código que mandó el gimnasio.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Boton } from '../componentes/Boton';
import { Campo } from '../componentes/Campo';
import { Mensaje } from '../componentes/Mensaje';
import { Pantalla } from '../componentes/Pantalla';
import { rutaDeSesion, useApp } from '../datos/ContextoApp';
import { ErrorApp, mensajeDeError } from '../datos/errores';

export default function Invitacion() {
  const { repo, cargando, entrar } = useApp();
  const router = useRouter();
  const [codigo, setCodigo] = useState('');
  const [celular, setCelular] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function crearCuenta() {
    setError('');
    setEnviando(true);
    try {
      const limpio = codigo.trim().toUpperCase();
      const sesion = await repo.canjearInvitacion(limpio, celular, contrasena, nombre);
      entrar(sesion);
      router.replace(rutaDeSesion(sesion));
    } catch (fallo) {
      if (fallo instanceof ErrorApp && fallo.codigo === 'suspendido') {
        router.replace('/suspendido');
        return;
      }
      setError(mensajeDeError(fallo));
      setEnviando(false);
    }
  }

  return (
    <Pantalla titulo="Escribe tu código">
      <Campo etiqueta="Código" valor={codigo} onCambiar={setCodigo} />
      <Campo etiqueta="Celular" tipo="celular" valor={celular} onCambiar={setCelular} />
      <Campo etiqueta="Contraseña" tipo="contrasena" valor={contrasena} onCambiar={setContrasena} />
      <Campo etiqueta="Tu nombre" valor={nombre} onCambiar={setNombre} />
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <Boton texto="Crear mi cuenta" onPress={crearCuenta} deshabilitado={cargando || enviando} />
      <Boton texto="Volver" variante="secundario" onPress={() => router.replace('/login')} />
    </Pantalla>
  );
}
