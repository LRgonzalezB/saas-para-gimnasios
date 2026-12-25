// Pruebas del inicio del cliente, con datos en memoria y "hoy" fijo.

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import Inicio from '../Inicio';

const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21'; // lunes

function crearRepo(cambiar?: (datos: ReturnType<typeof crearDatosDemo>) => void) {
  const datos = crearDatosDemo(HOY);
  cambiar?.(datos);
  return new RepositorioMemoria({ datos, hoy: () => HOY });
}

async function abrir(repo = crearRepo(), clienteId = 'c1', hoy = HOY) {
  await repo.entrarComo('cliente', clienteId);
  await render(
    <ProveedorApp repo={repo} hoy={() => hoy}>
      <Inicio />
    </ProveedorApp>,
  );
}

beforeEach(() => jest.clearAllMocks());

test('muestra la mensualidad activa con los días que quedan', async () => {
  await abrir();
  expect(await screen.findByText('Mensualidad activa')).toBeOnTheScreen();
  expect(screen.getByText('12')).toBeOnTheScreen();
  expect(screen.getByText(/días restantes · próximo pago el sábado, 2 de enero/)).toBeOnTheScreen();
});

test('muestra la rutina de hoy y lleva al detalle de un ejercicio', async () => {
  await abrir();
  expect(await screen.findByText('Lunes · Piernas')).toBeOnTheScreen();
  expect(screen.getByText('Sentadilla con barra')).toBeOnTheScreen();
  expect(screen.getByText('Prensa de piernas')).toBeOnTheScreen();
  expect(screen.getByText('Zancadas con mancuernas')).toBeOnTheScreen();
  expect(screen.getByText('4 × 10')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Sentadilla con barra'));
  expect(mockRouter.push).toHaveBeenCalledWith('/cliente/ejercicio/sentadilla');
});

test('el martes toca descansar y dice cuál es el próximo día', async () => {
  await abrir(crearRepo(), 'c1', '2026-12-22');
  expect(await screen.findByText('Hoy toca descansar')).toBeOnTheScreen();
  expect(screen.getByText('Tu próximo día: Miércoles · Empuje')).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
});

test('el miércoles toca empuje', async () => {
  await abrir(crearRepo(), 'c1', '2026-12-23');
  expect(await screen.findByText('Miércoles · Empuje')).toBeOnTheScreen();
  expect(screen.queryByText('Hoy toca descansar')).toBeNull();
});

test('el domingo el próximo día es el lunes', async () => {
  await abrir(crearRepo(), 'c1', '2026-12-20');
  expect(await screen.findByText('Tu próximo día: Lunes · Piernas')).toBeOnTheScreen();
});

test('con la mensualidad vencida lo dice y cuenta los días de atraso', async () => {
  await abrir(crearRepo(), 'c2');
  expect(await screen.findByText('Tu mensualidad venció')).toBeOnTheScreen();
  expect(screen.getByText('4')).toBeOnTheScreen();
  expect(screen.getByText(/días de atraso/)).toBeOnTheScreen();
});

test('cuenta las veces que vino este mes', async () => {
  await abrir();
  expect(await screen.findByText('Este mes viniste 4 veces')).toBeOnTheScreen();
});

test('con una sola visita dice "vez"', async () => {
  await abrir(
    crearRepo((d) => {
      d.asistencias = [{ clienteId: 'c1', fecha: HOY }];
    }),
  );
  expect(await screen.findByText('Este mes viniste 1 vez')).toBeOnTheScreen();
});

test('sin rutina ofrece elegir una', async () => {
  await abrir(
    crearRepo((d) => {
      d.clientes[0].rutinaId = null;
    }),
  );
  expect(await screen.findByText('Aún no tienes rutina')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Elegir rutina'));
  expect(mockRouter.push).toHaveBeenCalledWith('/cliente/rutinas');
});

test('si el gym está suspendido va a la pantalla de suspendido', async () => {
  await abrir(
    crearRepo((d) => {
      d.gimnasios[0].activo = false;
    }),
  );
  expect(mockRouter.replace).toHaveBeenCalledWith('/suspendido');
});

test('si no hay conexión muestra el mensaje', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'miCliente').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
});

test('un ejercicio repetido en el mismo día sale dos veces, sin avisos de claves', async () => {
  const avisos = jest.spyOn(console, 'error').mockImplementation(() => {});
  const repo = crearRepo((d) => {
    const dia = d.rutinas.find((r) => r.id === 'hip-ini')!.dias[0];
    dia.ejercicios.push({ ejercicioId: 'sentadilla', series: '2 × 5' });
  });
  await abrir(repo);
  expect(await screen.findAllByText('Sentadilla con barra')).toHaveLength(2);
  const claves = avisos.mock.calls.filter((c) => String(c[0]).includes('same key'));
  avisos.mockRestore();
  expect(claves).toEqual([]);
});
