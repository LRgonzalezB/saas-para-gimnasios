// Pruebas del catálogo de rutinas y del detalle de una rutina.

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import { colores } from '../../../tema';
import DetalleRutina from '../DetalleRutina';
import Rutinas from '../Rutinas';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockId = 'cal-ini';
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: mockId }),
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';

function crearRepo(cambiar?: (datos: ReturnType<typeof crearDatosDemo>) => void) {
  const datos = crearDatosDemo(HOY);
  cambiar?.(datos);
  return new RepositorioMemoria({ datos, hoy: () => HOY });
}

async function abrir(pantalla: ReactElement, repo = crearRepo()) {
  await repo.entrarComo('cliente');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      {pantalla}
    </ProveedorApp>,
  );
  return repo;
}

function abrirDetalle(id: string, repo = crearRepo()) {
  mockId = id;
  return abrir(<DetalleRutina />, repo);
}

beforeEach(() => jest.clearAllMocks());

describe('catálogo', () => {
  // Las tarjetas (no los filtros), en el orden en que salen.
  const tarjetas = () => screen.getAllByRole('button', { name: /ejercicios?/ });
  const tarjeta = (nombre: string) => screen.getByRole('button', { name: new RegExp(nombre) });

  test('solo lista lo que el gym puede hacer y explica la que falta', async () => {
    await abrir(<Rutinas />);
    expect(await screen.findByText('Hipertrofia para empezar')).toBeOnTheScreen();
    expect(screen.queryByText('Pesa rusa para bajar de peso')).toBeNull();
    expect(
      screen.getByText('Hay 1 rutina que no ves porque tu gym no tiene pesas rusas.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Todas' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Hipertrofia' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fuerza con tu peso' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Bajar de peso' })).toBeNull();
  });

  test('con dos ocultas lo dice en plural y nombra lo que falta', async () => {
    await abrir(
      <Rutinas />,
      crearRepo((d) => {
        d.gimnasios[0].equipo = ['barra', 'mancuernas'];
      }),
    );
    expect(
      await screen.findByText(
        'Hay 2 rutinas que no ves porque tu gym no tiene máquinas ni pesas rusas.',
      ),
    ).toBeOnTheScreen();
  });

  test('sin rutinas ocultas no dice nada', async () => {
    await abrir(
      <Rutinas />,
      crearRepo((d) => {
        d.gimnasios[0].equipo = ['barra', 'mancuernas', 'maquinas', 'pesas rusas'];
      }),
    );
    await screen.findByText('Pesa rusa para bajar de peso');
    expect(screen.queryByText(/que no ves/)).toBeNull();
  });

  test('cada tarjeta dice el nivel y cuántos ejercicios tiene', async () => {
    await abrir(<Rutinas />);
    await screen.findByText('Hipertrofia para empezar');
    expect(
      within(tarjeta('Hipertrofia para empezar')).getByText('Principiante, 8 ejercicios'),
    ).toBeOnTheScreen();
    expect(
      within(tarjeta('Hipertrofia intermedia')).getByText('Intermedio, 5 ejercicios'),
    ).toBeOnTheScreen();
  });

  test('cada tarjeta marca sus días reales y los dice en voz alta', async () => {
    await abrir(<Rutinas />);
    await screen.findByText('Hipertrofia para empezar');
    const primera = within(tarjeta('Hipertrofia para empezar'));
    for (const letra of ['L', 'M', 'X', 'J', 'V', 'S', 'D']) {
      expect(primera.getByText(letra)).toBeOnTheScreen();
    }
    expect(tarjeta('Hipertrofia para empezar')).toHaveAccessibleName(
      /Días: lunes, miércoles y viernes$/,
    );
    const calistenia = tarjeta('Calistenia desde cero');
    expect(calistenia).toHaveAccessibleName(
      'Calistenia desde cero, Principiante, 5 ejercicios. Días: lunes y jueves',
    );
    const marcados = within(calistenia).getAllByTestId('dia-toca');
    expect(marcados).toHaveLength(2);
    expect(marcados[0]).toHaveTextContent('L');
    expect(marcados[1]).toHaveTextContent('J');
  });

  test('la rutina del cliente sale primera, en azul y marcada', async () => {
    await abrir(
      <Rutinas />,
      crearRepo((d) => {
        d.clientes[0].rutinaId = 'cal-ini';
      }),
    );
    await screen.findByText('Tu rutina');
    const [primera, segunda] = tarjetas();
    expect(within(primera).getByText('Calistenia desde cero')).toBeOnTheScreen();
    expect(within(primera).getByText('Tu rutina')).toBeOnTheScreen();
    expect(screen.getAllByText('Tu rutina')).toHaveLength(1);
    expect(primera).toHaveStyle({ backgroundColor: colores.marca });
    expect(segunda).toHaveStyle({ backgroundColor: colores.panel });
  });

  test('filtra por objetivo', async () => {
    await abrir(<Rutinas />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Hipertrofia' }));
    expect(screen.getByText('Hipertrofia para empezar')).toBeOnTheScreen();
    expect(screen.getByText('Hipertrofia intermedia')).toBeOnTheScreen();
    expect(screen.queryByText('Calistenia desde cero')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByText('Calistenia desde cero')).toBeOnTheScreen();
  });

  test('al tocar una tarjeta abre el detalle', async () => {
    await abrir(<Rutinas />);
    await fireEvent.press(await screen.findByText('Calistenia desde cero'));
    expect(mockRouter.push).toHaveBeenCalledWith('/cliente/rutina/cal-ini');
  });

  test('si no hay conexión muestra el mensaje', async () => {
    const repo = crearRepo();
    jest.spyOn(repo, 'catalogo').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
    await abrir(<Rutinas />, repo);
    expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  });
});

describe('detalle', () => {
  test('muestra los días y permite usar la rutina', async () => {
    const repo = await abrirDetalle('cal-ini');
    expect(await screen.findByText('Lunes · Cuerpo completo')).toBeOnTheScreen();
    expect(screen.getByText('Jueves · Cuerpo completo')).toBeOnTheScreen();
    expect(screen.getByText('Burpees')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Usar esta rutina'));
    expect(await screen.findByText('Ya es tu rutina')).toBeOnTheScreen();
    expect(screen.queryByText('Usar esta rutina')).toBeNull();
    expect((await repo.miCliente()).rutinaId).toBe('cal-ini');
  });

  test('la rutina que ya usa sale como suya', async () => {
    await abrirDetalle('hip-ini');
    expect(await screen.findByText('Ya es tu rutina')).toBeOnTheScreen();
  });

  test('si falla al elegir muestra el mensaje y deja reintentar', async () => {
    const repo = crearRepo();
    jest.spyOn(repo, 'elegirRutina').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
    await abrirDetalle('cal-ini', repo);
    await fireEvent.press(await screen.findByText('Usar esta rutina'));
    expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
    expect(screen.getByText('Usar esta rutina')).toBeOnTheScreen();
  });

  test('una rutina que no existe no deja la pantalla en blanco', async () => {
    await abrirDetalle('no-existe');
    expect(await screen.findByText('Esa rutina no existe')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Volver'));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
