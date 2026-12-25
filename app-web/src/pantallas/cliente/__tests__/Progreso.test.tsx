// Pruebas del progreso del cliente: mejores pesos, gráfico y cerrar sesión.

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import { diaYMes, fechaCorta, sumarDias } from '../../../dominio/fechas';
import Progreso from '../Progreso';

const mockRouter = { replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

async function abrir(repo = crearRepo(), clienteId = 'c1') {
  await repo.entrarComo('cliente', clienteId);
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Progreso />
    </ProveedorApp>,
  );
  return repo;
}

const dia = (haceDias: number) => diaYMes(sumarDias(HOY, -haceDias));
const punto = (haceDias: number, kg: number) => `${dia(haceDias)}: ${kg} kilos`;
const corta = (haceDias: number) => fechaCorta(sumarDias(HOY, -haceDias));

// Un repositorio con los registros dados: [ejercicio, kilos, hace cuántos días].
function repoCon(registros: [string, number, number][]) {
  const datos = crearDatosDemo(HOY);
  datos.progreso = registros.map(([ejercicioId, pesoKg, haceDias], i) => ({
    id: `p${i + 1}`,
    clienteId: 'c1',
    ejercicioId,
    pesoKg,
    reps: 10,
    fecha: sumarDias(HOY, -haceDias),
  }));
  return new RepositorioMemoria({ datos, hoy: () => HOY });
}

const elegido = () => screen.getByTestId('peso-elegido');

beforeEach(() => jest.clearAllMocks());

test('hay un chip por ejercicio y empieza en el último anotado', async () => {
  await abrir();
  const sentadilla = await screen.findByRole('button', { name: 'Sentadilla con barra' });
  expect(sentadilla).toBeSelected();
  expect(screen.getByRole('button', { name: 'Press de banca' })).not.toBeSelected();
  expect(screen.getByText('Tu mejor peso en sentadilla con barra')).toBeOnTheScreen();
  expect(screen.getByTestId('mejor-peso')).toHaveTextContent('50 kg');
  expect(screen.getByText('10 kg más que la primera vez')).toBeOnTheScreen();
});

test('al elegir otro ejercicio cambia todo', async () => {
  await abrir();
  await fireEvent.press(await screen.findByRole('button', { name: 'Press de banca' }));
  expect(screen.getByText('Tu mejor peso en press de banca')).toBeOnTheScreen();
  expect(screen.getByTestId('mejor-peso')).toHaveTextContent('30 kg');
  expect(elegido()).toHaveTextContent('30 kg');
  expect(screen.queryByText(/más que la primera vez/)).toBeNull();
  expect(screen.getByRole('button', { name: punto(9, 30) })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: punto(7, 50) })).toBeNull();
});

test('la subida se oculta si no subió', async () => {
  await abrir(
    repoCon([
      ['press', 40, 14],
      ['press', 35, 7],
    ]),
  );
  await screen.findByTestId('mejor-peso');
  expect(screen.queryByText(/más que la primera vez/)).toBeNull();
});

test('la subida con decimales no arrastra errores de cálculo', async () => {
  await abrir(
    repoCon([
      ['press', 37.6, 14],
      ['press', 40.1, 7],
    ]),
  );
  expect(await screen.findByText('2.5 kg más que la primera vez')).toBeOnTheScreen();
});

test('tocar un punto del gráfico muestra su peso', async () => {
  await abrir();
  await screen.findByTestId('mejor-peso');
  expect(elegido()).toHaveTextContent('50 kg');
  await fireEvent.press(screen.getByRole('button', { name: punto(21, 40) }));
  expect(elegido()).toHaveTextContent('40 kg');
});

test('últimas veces son las cuatro más recientes, aunque lleguen desordenadas', async () => {
  const repo = repoCon([
    ['press', 30, 3],
    ['press', 20, 30],
    ['press', 27, 10],
    ['press', 22, 24],
    ['press', 25, 17],
  ]);
  await abrir(repo);
  expect(await screen.findByText('Últimas veces')).toBeOnTheScreen();
  const filas = screen.getAllByTestId('ultima-vez');
  expect(filas).toHaveLength(4);
  [
    [3, 30],
    [10, 27],
    [17, 25],
    [24, 22],
  ].forEach(([haceDias, kg], i) => {
    expect(within(filas[i]).getByText(corta(haceDias))).toBeOnTheScreen();
    expect(within(filas[i]).getByText(`${kg} kg × 10`)).toBeOnTheScreen();
  });
});

test('con peso cero también se ve', async () => {
  const repo = crearRepo();
  await repo.entrarComo('cliente', 'c2');
  await repo.guardarProgreso('flexiones', 0, 12);
  await abrir(repo, 'c2');
  expect(await screen.findByTestId('mejor-peso')).toHaveTextContent('0 kg');
  expect(screen.getByText('0 kg × 12')).toBeOnTheScreen();
});

test('sin registros lo dice', async () => {
  await abrir(crearRepo(), 'c2');
  expect(await screen.findByText('Aún no registras nada')).toBeOnTheScreen();
});

test('si no hay conexión muestra el mensaje y se puede salir', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'miProgreso').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Cerrar sesión')).toBeOnTheScreen();
});

test('cerrar sesión sale y va al login', async () => {
  const repo = await abrir();
  await fireEvent.press(await screen.findByText('Cerrar sesión'));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/login'));
  expect(await repo.sesionActual()).toBeNull();
});
