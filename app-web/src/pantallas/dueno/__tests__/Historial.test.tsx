// Pruebas del historial de pagos del dueño, con datos en memoria y "hoy" fijo.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo, type PagoGuardado } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import Historial from '../Historial';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';

const pago = (id: string, clienteId: string, fecha: string, anulado = false): PagoGuardado => ({
  id,
  clienteId,
  monto: 70,
  fecha,
  venceAntes: fecha,
  venceDespues: fecha,
  anulado,
});

// c1 Lucía, c2 Carlos, c3 Diego, c4 María.
const PAGOS = [
  pago('a', 'c4', '2026-11-30'),
  pago('b', 'c1', '2026-12-01'),
  pago('c', 'c2', '2026-12-18', true),
  pago('d', 'c3', '2026-12-21'),
];

function crearRepo(pagos = PAGOS, hojaUrl: string | null = null) {
  const datos = crearDatosDemo(HOY);
  datos.pagos = pagos;
  datos.gimnasios[0].hojaUrl = hojaUrl;
  return new RepositorioMemoria({ datos, hoy: () => HOY });
}

async function abrir(repo = crearRepo(), hoy = HOY) {
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo} hoy={() => hoy}>
      <Historial />
    </ProveedorApp>,
  );
  return repo;
}

const mes = (nombre: string) => screen.getByRole('button', { name: nombre });

beforeEach(() => jest.clearAllMocks());

test('muestra lo cobrado este mes, sin los anulados ni los de otro mes', async () => {
  await abrir();
  expect(await screen.findByText('Cobraste S/ 140')).toBeOnTheScreen();
  expect(screen.getByText('2 pagos en diciembre')).toBeOnTheScreen();
  expect(screen.getByText('Lucía Ramos')).toBeOnTheScreen();
  expect(screen.getByText('1 de diciembre')).toBeOnTheScreen();
  expect(screen.getByText('Diego Paredes')).toBeOnTheScreen();
  expect(screen.getByText('21 de diciembre')).toBeOnTheScreen();
  expect(screen.getAllByText('S/ 70')).toHaveLength(2);
  expect(screen.queryByText('Carlos Huamán')).toBeNull();
  expect(screen.queryByText('María Quispe')).toBeNull();
});

test('elegir "Noviembre" cambia la lista y el total', async () => {
  const repo = crearRepo();
  const pedir = jest.spyOn(repo, 'pagos');
  await abrir(repo);
  await screen.findByText('Cobraste S/ 140');
  await fireEvent.press(mes('Noviembre'));
  expect(pedir).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30');
  expect(screen.getByText('Cobraste S/ 70')).toBeOnTheScreen();
  expect(screen.getByText('1 pago en noviembre')).toBeOnTheScreen();
  expect(screen.getByText('María Quispe')).toBeOnTheScreen();
  expect(screen.queryByText('Lucía Ramos')).toBeNull();
  expect(mes('Noviembre').props.accessibilityState).toEqual({ selected: true });
  expect(mes('Diciembre').props.accessibilityState).toEqual({ selected: false });
});

test('mientras llega el mes elegido no enseña los pagos del anterior', async () => {
  const repo = crearRepo();
  await abrir(repo);
  await screen.findByText('Cobraste S/ 140');
  jest.spyOn(repo, 'pagos').mockReturnValue(new Promise(() => {}));
  await fireEvent.press(mes('Noviembre'));
  expect(screen.queryByText(/Cobraste/)).toBeNull();
  expect(screen.queryByText('Lucía Ramos')).toBeNull();
});

test('el selector ofrece el mes actual y los 5 anteriores, del más viejo al actual', async () => {
  const repo = crearRepo([]);
  const pedir = jest.spyOn(repo, 'pagos');
  await abrir(repo, '2027-02-10');
  await screen.findByText('Todavía no hay pagos este mes');
  const nombres = screen
    .getAllByRole('button')
    .map((boton) => boton.props.accessibilityLabel)
    .filter((n) => n !== 'Volver');
  expect(nombres).toEqual(['Setiembre', 'Octubre', 'Noviembre', 'Diciembre', 'Enero', 'Febrero']);
  expect(pedir).toHaveBeenLastCalledWith('2027-02-01', '2027-02-28');
  await fireEvent.press(mes('Diciembre'));
  expect(pedir).toHaveBeenLastCalledWith('2026-12-01', '2026-12-31');
});

test('sin pagos dice "Todavía no hay pagos este mes"', async () => {
  await abrir(crearRepo([]));
  expect(await screen.findByText('Todavía no hay pagos este mes')).toBeOnTheScreen();
  expect(screen.getByText('Cobraste S/ 0')).toBeOnTheScreen();
});

test('sin hoja no sale el botón de Google Sheets', async () => {
  await abrir();
  await screen.findByText('Cobraste S/ 140');
  expect(screen.queryByText('Abrir en Google Sheets')).toBeNull();
  expect(screen.queryByText('La hoja se actualiza sola con cada pago.')).toBeNull();
});

test('con hoja, el botón la abre', async () => {
  const abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await abrir(crearRepo(PAGOS, 'https://docs.google.com/spreadsheets/d/abc'));
  await fireEvent.press(await screen.findByText('Abrir en Google Sheets'));
  expect(abrirUrl).toHaveBeenCalledWith('https://docs.google.com/spreadsheets/d/abc');
  expect(screen.getByText('La hoja se actualiza sola con cada pago.')).toBeOnTheScreen();
});

test('"Volver" regresa a la pantalla de pagos', async () => {
  await abrir();
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));
  expect(mockRouter.replace).toHaveBeenCalledWith('/dueno');
});

test('si no se pueden pedir los pagos muestra el mensaje', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'pagos').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.queryByText(/Cobraste/)).toBeNull();
});
