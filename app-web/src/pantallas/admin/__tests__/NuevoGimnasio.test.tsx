// Pruebas del alta de un gimnasio: validaciones, código del dueño y WhatsApp.

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import NuevoGimnasio from '../NuevoGimnasio';

const mockRouter = { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const HOY = '2026-12-21';

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

async function abrir(repo = crearRepo()) {
  await repo.entrarComo('superadmin');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <NuevoGimnasio />
    </ProveedorApp>,
  );
  return repo;
}

async function llenar(nombre: string, mensualidad: string, cuota: string, celular: string) {
  await fireEvent.changeText(screen.getByLabelText('Nombre del gimnasio'), nombre);
  await fireEvent.changeText(screen.getByLabelText('Mensualidad de cada cliente (S/)'), mensualidad);
  await fireEvent.changeText(screen.getByLabelText('Cuota que te paga al mes (S/)'), cuota);
  await fireEvent.changeText(screen.getByLabelText('Celular del dueño'), celular);
}

const crear = () => fireEvent.press(screen.getByText('Crear gimnasio'));

beforeEach(() => jest.clearAllMocks());

test('crea el gym, muestra el código del dueño y lo envía por WhatsApp', async () => {
  const repo = crearRepo();
  const crearGym = jest.spyOn(repo, 'crearGimnasio');
  const abrirEnlace = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await abrir(repo);
  await llenar(' Iron Sur ', '80', '150', '987 654 321');
  await crear();

  expect(crearGym).toHaveBeenCalledWith({
    nombre: 'Iron Sur',
    mensualidad: 80,
    cuotaSaas: 150,
    celularDueno: '987654321',
  });
  const { invitacion } = await crearGym.mock.results[0].value;
  expect(screen.getByText(invitacion.codigo)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Enviar por WhatsApp'));
  const enlace = abrirEnlace.mock.calls[0][0];
  expect(enlace.startsWith('https://wa.me/51987654321')).toBe(true);
  expect(decodeURIComponent(enlace)).toContain('Iron Sur');
  expect(decodeURIComponent(enlace)).toContain(invitacion.codigo);
});

test('acepta montos con coma decimal', async () => {
  const repo = crearRepo();
  const crearGym = jest.spyOn(repo, 'crearGimnasio');
  await abrir(repo);
  await llenar('Iron Sur', '80,50', '150.5', '987654321');
  await crear();
  expect(crearGym).toHaveBeenCalledWith(
    expect.objectContaining({ mensualidad: 80.5, cuotaSaas: 150.5 }),
  );
});

const MONTOS = 'La mensualidad y la cuota deben ser números mayores que 0';

test.each([
  ['Iron Sur', '', '150', '987654321', 'Completa todos los campos'],
  ['   ', '80', '150', '987654321', 'Completa todos los campos'],
  ['Iron Sur', '0', '150', '987654321', MONTOS],
  ['Iron Sur', '80', '-5', '987654321', MONTOS],
  ['Iron Sur', 'ochenta', '150', '987654321', MONTOS],
  ['Iron Sur', '80', '1,500.00', '987654321', MONTOS],
  ['Iron Sur', '80', '150', '123', 'Celular no válido'],
])('con "%s", "%s", "%s" y "%s" dice "%s"', async (nombre, mensualidad, cuota, celular, aviso) => {
  const repo = crearRepo();
  const crearGym = jest.spyOn(repo, 'crearGimnasio');
  await abrir(repo);
  await llenar(nombre, mensualidad, cuota, celular);
  await crear();
  expect(screen.getByText(aviso)).toBeOnTheScreen();
  expect(crearGym).not.toHaveBeenCalled();
});

test('si no se puede crear muestra el mensaje y conserva lo escrito', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'crearGimnasio').mockRejectedValue(new ErrorApp('sin_permiso', 'No tienes permiso'));
  await abrir(repo);
  await llenar('Iron Sur', '80', '150', '987654321');
  await crear();
  expect(screen.getByText('No tienes permiso')).toBeOnTheScreen();
  expect(screen.getByLabelText('Nombre del gimnasio').props.value).toBe('Iron Sur');
});

test('dos toques rápidos crean un solo gym', async () => {
  const repo = crearRepo();
  const crearGym = jest.spyOn(repo, 'crearGimnasio');
  await abrir(repo);
  await llenar('Iron Sur', '80', '150', '987654321');
  const boton = screen.getByText('Crear gimnasio');
  // Los dos dentro del mismo "act": la pantalla no alcanza a apagar el botón.
  await act(async () => {
    void fireEvent.press(boton);
    void fireEvent.press(boton);
  });
  expect(crearGym).toHaveBeenCalledTimes(1);
});

test('si WhatsApp no abre lo dice y el código sigue a la vista', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
  await abrir();
  await llenar('Iron Sur', '80', '150', '987654321');
  await crear();
  await fireEvent.press(screen.getByText('Enviar por WhatsApp'));
  expect(screen.getByText('No se pudo abrir WhatsApp. Pásale el código tú.')).toBeOnTheScreen();
});

test('"Crear otro gimnasio" limpia la pantalla y "Volver" regresa', async () => {
  await abrir();
  await llenar('Iron Sur', '80', '150', '987654321');
  await crear();
  await fireEvent.press(screen.getByText('Crear otro gimnasio'));
  expect(screen.getByLabelText('Nombre del gimnasio').props.value).toBe('');
  expect(screen.queryByText('Enviar por WhatsApp')).toBeNull();
  await fireEvent.press(screen.getByText('Volver'));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('"Volver" sin pantalla anterior va a /admin', async () => {
  mockRouter.canGoBack.mockReturnValueOnce(false);
  await abrir();
  await fireEvent.press(screen.getByText('Volver'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/admin');
});

test('sin conexión al crear pide revisar la lista antes de reintentar', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'crearGimnasio').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await llenar('Iron Sur', '80', '150', '987654321');
  await crear();
  expect(
    screen.getByText(
      'No se pudo confirmar. Revisa la lista de gimnasios antes de volver a intentarlo.',
    ),
  ).toBeOnTheScreen();
});

test('mientras se crea no se puede "Volver"', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'crearGimnasio').mockReturnValue(new Promise(() => {}));
  await abrir(repo);
  await llenar('Iron Sur', '80', '150', '987654321');
  // Sin "await": la creación no termina, así que el toque tampoco.
  await act(async () => {
    void crear();
  });
  await fireEvent.press(screen.getByText('Volver'));
  expect(mockRouter.back).not.toHaveBeenCalled();
});
