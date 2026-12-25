// Pruebas de la sesión de la app: arranque, modo demo, salir, rutas y
// pantalla de servicio suspendido.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import Inicio from '../../../app/index';
import { SoloRol } from '../../componentes/SoloRol';
import Suspendido from '../../pantallas/Suspendido';
import { ProveedorApp, rutaDeSesion, useApp } from '../ContextoApp';
import { ErrorApp } from '../errores';
import { RepositorioMemoria } from '../memoria';

const mockReplace = jest.fn();
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text>{`ir a ${href}`}</Text>,
  };
});

const sesion = (rol: 'cliente' | 'dueno' | 'superadmin') => ({
  rol,
  nombre: 'X',
  gimnasioId: null,
  clienteId: null,
});

test('cada rol tiene su ruta', () => {
  expect(rutaDeSesion(null)).toBe('/login');
  expect(rutaDeSesion(sesion('cliente'))).toBe('/cliente/inicio');
  expect(rutaDeSesion(sesion('dueno'))).toBe('/dueno');
  expect(rutaDeSesion(sesion('superadmin'))).toBe('/admin');
});

test('al abrir con sesión guardada va a la pantalla de su rol', async () => {
  const repo = new RepositorioMemoria();
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo}>
      <Inicio />
    </ProveedorApp>,
  );
  expect(await screen.findByText('ir a /dueno')).toBeOnTheScreen();
});

test('si falla al leer la sesión, va al inicio de sesión', async () => {
  const repo = new RepositorioMemoria();
  jest.spyOn(repo, 'sesionActual').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await render(
    <ProveedorApp repo={repo}>
      <Inicio />
    </ProveedorApp>,
  );
  expect(await screen.findByText('ir a /login')).toBeOnTheScreen();
});

// Muestra el rol actual y permite usar la demo y salir.
function Sonda() {
  const { sesion, usarDemo, salir } = useApp();
  return (
    <>
      <Text>{`rol: ${sesion?.rol ?? 'ninguno'}`}</Text>
      <Pressable onPress={() => usarDemo('cliente')}>
        <Text>demo</Text>
      </Pressable>
      <Pressable onPress={salir}>
        <Text>salir</Text>
      </Pressable>
    </>
  );
}

test('usar la demo entra, y salir cierra la sesión', async () => {
  await render(
    <ProveedorApp repo={new RepositorioMemoria()}>
      <Sonda />
    </ProveedorApp>,
  );
  await fireEvent.press(screen.getByText('demo'));
  expect(await screen.findByText('rol: cliente')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('salir'));
  expect(await screen.findByText('rol: ninguno')).toBeOnTheScreen();
});

test('la pantalla de suspendido permite cerrar sesión', async () => {
  const repo = new RepositorioMemoria();
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo}>
      <Suspendido />
    </ProveedorApp>,
  );
  expect(screen.getByText('Servicio suspendido')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Cerrar sesión'));
  expect(mockReplace).toHaveBeenCalledWith('/login');
  expect(await repo.sesionActual()).toBeNull();
});

test('las pantallas de un rol mandan a /login a quien no lo tiene', async () => {
  const repo = new RepositorioMemoria();
  await repo.entrarComo('cliente');
  await render(
    <ProveedorApp repo={repo}>
      <SoloRol rol="cliente">
        <Text>solo clientes</Text>
      </SoloRol>
      <SoloRol rol="dueno">
        <Text>solo dueños</Text>
      </SoloRol>
    </ProveedorApp>,
  );
  expect(await screen.findByText('solo clientes')).toBeOnTheScreen();
  expect(screen.queryByText('solo dueños')).toBeNull();
  expect(screen.getByText('ir a /login')).toBeOnTheScreen();
});

test('la pantalla de suspendido permite reintentar (vuelve a la entrada)', async () => {
  const repo = new RepositorioMemoria();
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo}>
      <Suspendido />
    </ProveedorApp>,
  );
  await fireEvent.press(screen.getByText('Reintentar'));
  expect(mockReplace).toHaveBeenCalledWith('/');
  expect(await repo.sesionActual()).not.toBeNull();
});
