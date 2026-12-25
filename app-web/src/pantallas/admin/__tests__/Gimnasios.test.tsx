// Pruebas de la lista de gimnasios del super admin, con datos en memoria.

import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import { colores } from '../../../tema';
import Gimnasios from '../Gimnasios';

const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';
const SIN_RED = new ErrorApp('red', 'No hay conexión');

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

// Un gym que pagó el mes pasado: este mes todavía no.
function repoConPagoViejo() {
  const datos = crearDatosDemo(HOY);
  datos.gimnasios[0].pagadoMesDe = '2026-11';
  return new RepositorioMemoria({ datos, hoy: () => HOY });
}

async function abrir(repo = crearRepo()) {
  await repo.entrarComo('superadmin');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Gimnasios />
    </ProveedorApp>,
  );
  await screen.findByText('Cerrar sesión');
  return repo;
}

const gym = (id: string) => within(screen.getByTestId(`gimnasio-${id}`));
const cifra = (nombre: string) => within(screen.getByTestId(`cifra-${nombre}`));
const barra = () => within(screen.getByTestId('barra-fija'));
const tocar = (id: string, texto: string) => fireEvent.press(gym(id).getByText(texto));
const fondoDe = (id: string, texto: string) =>
  StyleSheet.flatten(gym(id).getByText(texto).props.style).backgroundColor;

beforeEach(() => jest.clearAllMocks());

test('muestra activos, cobrado, pendiente y la etiqueta de cada gym', async () => {
  await abrir();
  expect(cifra('activos').getByText('2')).toBeOnTheScreen();
  expect(cifra('cobrado').getByText('S/ 180')).toBeOnTheScreen();
  expect(cifra('pendiente').getByText('S/ 150')).toBeOnTheScreen();
  expect(fondoDe('g1', 'Pagado')).toBe(colores.ok);
  expect(fondoDe('g2', 'Debe')).toBe(colores.mal);
  expect(fondoDe('g3', 'Suspendido')).toBe(colores.suave);
});

test('"Marcar pagado" pone la etiqueta "Pagado" y baja el pendiente', async () => {
  const repo = await abrir();
  await tocar('g2', 'Marcar pagado');
  expect(gym('g2').getByText('Pagado')).toBeOnTheScreen();
  expect(cifra('pendiente').getByText('S/ 0')).toBeOnTheScreen();
  expect(cifra('cobrado').getByText('S/ 330')).toBeOnTheScreen();
  expect(screen.queryByText('Marcar pagado')).toBeNull();
  expect((await repo.gimnasios())[1].pagadoMes).toBe(true);
});

test('"Suspender" pide confirmar y "Cancelar" no cambia nada', async () => {
  const repo = crearRepo();
  const actualizar = jest.spyOn(repo, 'actualizarGimnasio');
  await abrir(repo);
  await tocar('g1', 'Suspender');
  expect(
    gym('g1').getByText('Su dueño y sus clientes no podrán usar la app. ¿Suspender?'),
  ).toBeOnTheScreen();
  await tocar('g1', 'Cancelar');
  expect(gym('g1').getByText('Pagado')).toBeOnTheScreen();
  expect(gym('g1').queryByText('Sí, suspender')).toBeNull();
  expect(actualizar).not.toHaveBeenCalled();
});

test('confirmar suspende y después se puede "Reactivar"', async () => {
  const repo = await abrir();
  await tocar('g1', 'Suspender');
  await tocar('g1', 'Sí, suspender');
  expect(gym('g1').getByText('Suspendido')).toBeOnTheScreen();
  expect(cifra('activos').getByText('1')).toBeOnTheScreen();
  expect((await repo.gimnasios())[0].activo).toBe(false);
  await tocar('g1', 'Reactivar');
  expect(gym('g1').getByText('Pagado')).toBeOnTheScreen();
  expect((await repo.gimnasios())[0].activo).toBe(true);
});

test('tocar un equipo lo activa y volver a tocarlo lo quita', async () => {
  const repo = crearRepo();
  const actualizar = jest.spyOn(repo, 'actualizarGimnasio');
  await abrir(repo);
  const chip = () => gym('g1').getByRole('checkbox', { name: 'pesas rusas' });
  expect(chip()).not.toBeChecked();
  await tocar('g1', 'pesas rusas');
  expect(actualizar).toHaveBeenLastCalledWith('g1', {
    equipo: ['barra', 'mancuernas', 'maquinas', 'pesas rusas'],
  });
  expect(chip()).toBeChecked();
  await tocar('g1', 'pesas rusas');
  expect(actualizar).toHaveBeenLastCalledWith('g1', {
    equipo: ['barra', 'mancuernas', 'maquinas'],
  });
  expect(chip()).not.toBeChecked();
});

test('dos toques seguidos guardan una sola vez', async () => {
  const repo = crearRepo();
  const actualizar = jest.spyOn(repo, 'actualizarGimnasio');
  await abrir(repo);
  const boton = gym('g2').getByText('Marcar pagado');
  // Los dos dentro del mismo "act": la pantalla no alcanza a apagar el botón.
  await act(async () => {
    void fireEvent.press(boton);
    void fireEvent.press(boton);
  });
  expect(actualizar).toHaveBeenCalledTimes(1);
});

test('si no se puede guardar, el error sale en la barra fija', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'actualizarGimnasio').mockRejectedValue(SIN_RED);
  await abrir(repo);
  await tocar('g2', 'Marcar pagado');
  expect(barra().getByText('No hay conexión')).toBeOnTheScreen();
  expect(gym('g2').getByText('Debe')).toBeOnTheScreen();
});

test('si se pierde la respuesta, vuelve a pedir la lista', async () => {
  const repo = crearRepo();
  const real = repo.actualizarGimnasio.bind(repo);
  jest.spyOn(repo, 'actualizarGimnasio').mockImplementation(async (id, cambios) => {
    await real(id, cambios);
    throw SIN_RED;
  });
  await abrir(repo);
  await tocar('g2', 'Marcar pagado');
  expect(barra().getByText('No hay conexión')).toBeOnTheScreen();
  expect(gym('g2').getByText('Pagado')).toBeOnTheScreen();
});

test('"Subir videos" lleva a la pantalla de videos', async () => {
  await abrir();
  await fireEvent.press(screen.getByText('Subir videos'));
  expect(mockRouter.push).toHaveBeenCalledWith('/admin/video');
});

test('lleva a "Nuevo gimnasio" y cierra sesión', async () => {
  const repo = await abrir();
  await fireEvent.press(screen.getByText('Nuevo gimnasio'));
  expect(mockRouter.push).toHaveBeenCalledWith('/admin/nuevo-gimnasio');
  await fireEvent.press(screen.getByText('Cerrar sesión'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  expect(await repo.sesionActual()).toBeNull();
});

test('si no se puede pedir la lista muestra el mensaje y se puede salir', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'gimnasios').mockRejectedValue(SIN_RED);
  await abrir(repo);
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.queryByTestId('cifra-activos')).toBeNull();
});

test('un gym que pagó el mes pasado sale como "Debe"', async () => {
  await abrir(repoConPagoViejo());
  expect(fondoDe('g1', 'Debe')).toBe(colores.mal);
  expect(gym('g1').getByText('Marcar pagado')).toBeOnTheScreen();
  expect(cifra('cobrado').getByText('S/ 0')).toBeOnTheScreen();
});

test('"Quitar pagado" vuelve a poner "Debe"', async () => {
  const repo = await abrir();
  await tocar('g1', 'Quitar pagado');
  expect(gym('g1').getByText('Debe')).toBeOnTheScreen();
  expect(gym('g1').queryByText('Quitar pagado')).toBeNull();
  expect(gym('g1').getByText('Marcar pagado')).toBeOnTheScreen();
  expect((await repo.gimnasios())[0].pagadoMes).toBe(false);
});

test('"Quitar pagado" no sale si el gym debe o está suspendido', async () => {
  await abrir();
  expect(gym('g2').queryByText('Quitar pagado')).toBeNull();
  expect(gym('g3').queryByText('Quitar pagado')).toBeNull();
});

describe('hoja de Google', () => {
  const HOJA = 'https://docs.google.com/spreadsheets/d/1AbC-d_E2/edit';
  const casilla = (id: string) => gym(id).getByLabelText('Dirección de la hoja de Google');

  test('"Guardar hoja" guarda la dirección del gym', async () => {
    const repo = await abrir();
    expect(gym('g1').queryByText('Guardar hoja')).toBeNull(); // nada que guardar
    await fireEvent.changeText(casilla('g1'), HOJA);
    await tocar('g1', 'Guardar hoja');
    expect((await repo.gimnasios())[0].hojaUrl).toBe(HOJA);
    expect(casilla('g1').props.value).toBe(HOJA);
    expect(gym('g1').queryByText('Guardar hoja')).toBeNull();
  });

  test('una dirección que no es de Google Sheets muestra el mensaje y no se guarda', async () => {
    const repo = await abrir();
    await fireEvent.changeText(casilla('g2'), 'hola');
    await tocar('g2', 'Guardar hoja');
    expect(barra().getByText('Pega la dirección de una hoja de Google Sheets.')).toBeOnTheScreen();
    expect((await repo.gimnasios())[1].hojaUrl).toBeNull();
    expect(casilla('g2').props.value).toBe('hola'); // lo escrito no se borra
  });

  test('borrarla y guardar la quita', async () => {
    const datos = crearDatosDemo(HOY);
    datos.gimnasios[0].hojaUrl = HOJA;
    const repo = await abrir(new RepositorioMemoria({ datos, hoy: () => HOY }));
    expect(casilla('g1').props.value).toBe(HOJA);
    await fireEvent.changeText(casilla('g1'), '');
    await tocar('g1', 'Guardar hoja');
    expect((await repo.gimnasios())[0].hojaUrl).toBeNull();
  });
});
