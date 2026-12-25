// Pruebas de la pantalla de inicio de sesión, con datos en memoria.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ProveedorApp, useApp } from '../../datos/ContextoApp';
import { RepositorioMemoria } from '../../datos/memoria';
import { colores } from '../../tema';
import Login from '../Login';

const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

// Muestra quién entró.
function Sonda() {
  return <Text>{`rol: ${useApp().sesion?.rol ?? 'ninguno'}`}</Text>;
}

async function abrir(repo?: RepositorioMemoria) {
  await render(
    <ProveedorApp repo={repo}>
      <Login />
      <Sonda />
    </ProveedorApp>,
  );
}

async function escribirYEntrar(celular: string, contrasena: string) {
  await fireEvent.changeText(screen.getByLabelText('Celular'), celular);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), contrasena);
  await fireEvent.press(screen.getByText('Entrar'));
}

beforeEach(() => jest.clearAllMocks());

test('entra con celular y contraseña', async () => {
  await abrir(new RepositorioMemoria());
  expect(screen.getByText('Hoy toca entrenar')).toBeOnTheScreen();
  await escribirYEntrar('900000002', 'demo1234');
  expect(await screen.findByText('rol: dueno')).toBeOnTheScreen();
  expect(mockRouter.replace).toHaveBeenCalledWith('/dueno');
});

test('contraseña mala: muestra el mensaje y no entra', async () => {
  await abrir(new RepositorioMemoria());
  await escribirYEntrar('900000002', 'otra-clave');
  expect(await screen.findByText('Celular o contraseña incorrectos')).toBeOnTheScreen();
  expect(screen.getByText('rol: ninguno')).toBeOnTheScreen();
});

test('la demo entra sin contraseña con el rol elegido', async () => {
  await abrir(new RepositorioMemoria());
  await fireEvent.press(screen.getByText('Ver demo'));
  await fireEvent.press(screen.getByText('Dueño'));
  expect(await screen.findByText('rol: dueno')).toBeOnTheScreen();
  expect(mockRouter.replace).toHaveBeenCalledWith('/dueno');
});

test('el botón "Tengo un código" lleva a la invitación', async () => {
  await abrir(new RepositorioMemoria());
  await fireEvent.press(screen.getByText('Tengo un código'));
  expect(mockRouter.push).toHaveBeenCalledWith('/invitacion');
});

test('sin servidor configurado avisa, y la demo sigue funcionando', async () => {
  await abrir();
  const aviso = await screen.findByText('Falta configurar el servidor (ver GUIA.md)');
  expect(aviso).toHaveStyle({ color: colores.suave }); // no es un error: la demo funciona
  await escribirYEntrar('900000002', 'demo1234');
  expect(screen.getByText('rol: ninguno')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Ver demo'));
  await fireEvent.press(screen.getByText('Cliente'));
  expect(await screen.findByText('rol: cliente')).toBeOnTheScreen();
});

test('la opción de super admin de la demo dice que es solo para ti', async () => {
  await abrir(new RepositorioMemoria());
  await fireEvent.press(screen.getByText('Ver demo'));
  expect(screen.getByText('Super admin (solo para ti)')).toBeOnTheScreen();
});
