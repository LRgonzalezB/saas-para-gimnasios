// Pruebas del alta de un cliente: código de invitación y WhatsApp.

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import NuevoCliente from '../NuevoCliente';
import Pagos from '../Pagos';

const mockRouter = { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

async function abrir(repo = crearRepo()) {
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <NuevoCliente />
    </ProveedorApp>,
  );
  return repo;
}

async function crear(nombre: string, celular: string) {
  await fireEvent.changeText(screen.getByLabelText('Nombre'), nombre);
  await fireEvent.changeText(screen.getByLabelText('Celular'), celular);
  await fireEvent.press(screen.getByText('Crear invitación'));
}

beforeEach(() => jest.clearAllMocks());

test('crea el código y lo envía por WhatsApp', async () => {
  const repo = crearRepo();
  const invitar = jest.spyOn(repo, 'invitarCliente');
  const abrirEnlace = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await abrir(repo);
  await crear('Ana', '987 654 321');

  const { codigo } = await invitar.mock.results[0].value;
  expect(screen.getByText(codigo)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Enviar por WhatsApp'));
  const enlace = abrirEnlace.mock.calls[0][0];
  expect(enlace.startsWith('https://wa.me/51987654321')).toBe(true);
  expect(decodeURIComponent(enlace)).toContain('Gym Fuerza Barrio');
  expect(decodeURIComponent(enlace)).toContain(codigo);
});

test('"Invitar a otro" limpia la pantalla', async () => {
  await abrir();
  await crear('Ana', '987654321');
  await fireEvent.press(screen.getByText('Invitar a otro'));
  expect(screen.getByLabelText('Nombre').props.value).toBe('');
  expect(screen.queryByText('Enviar por WhatsApp')).toBeNull();
});

test.each([
  ['Ana', '123', 'Celular no válido'],
  ['   ', '987654321', 'Escribe el nombre del cliente'],
])('con nombre "%s" y celular "%s" dice "%s"', async (nombre, celular, mensaje) => {
  const repo = crearRepo();
  const invitar = jest.spyOn(repo, 'invitarCliente');
  await abrir(repo);
  await crear(nombre, celular);
  expect(screen.getByText(mensaje)).toBeOnTheScreen();
  expect(invitar).not.toHaveBeenCalled();
});

test('si no hay conexión muestra el mensaje y conserva lo escrito', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'invitarCliente').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await crear('Ana', '987654321');
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByLabelText('Nombre').props.value).toBe('Ana');
});

test('si WhatsApp no abre lo dice y el código sigue a la vista', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
  await abrir();
  await crear('Ana', '987654321');
  await fireEvent.press(screen.getByText('Enviar por WhatsApp'));
  expect(screen.getByText('No se pudo abrir WhatsApp. Pásale el código tú.')).toBeOnTheScreen();
});

test('"Volver" regresa a pagos', async () => {
  await abrir();
  await fireEvent.press(screen.getByText('Volver'));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('dos toques rápidos en "Crear invitación" crean un solo código', async () => {
  const repo = crearRepo();
  const invitar = jest.spyOn(repo, 'invitarCliente');
  await abrir(repo);
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Ana');
  await fireEvent.changeText(screen.getByLabelText('Celular'), '987654321');
  const boton = screen.getByText('Crear invitación');
  // Los dos dentro del mismo "act": la pantalla no alcanza a apagar el botón.
  await act(async () => {
    void fireEvent.press(boton);
    void fireEvent.press(boton);
  });
  expect(invitar).toHaveBeenCalledTimes(1);
});

test('al volver a Pagos el cliente nuevo ya aparece, aunque no haya creado su cuenta', async () => {
  const repo = await abrir();
  await crear('Beto Nuevo', '987654321');
  await screen.findByText('Enviar por WhatsApp');
  await screen.unmount();
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Pagos />
    </ProveedorApp>,
  );
  await fireEvent.changeText(await screen.findByLabelText('Buscar cliente'), 'beto');
  expect(screen.getByText('Beto Nuevo')).toBeOnTheScreen();
});
