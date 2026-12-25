// Pruebas del detalle de un ejercicio: pasos, video y guardar el peso.

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import Ejercicio from '../Ejercicio';

const mockRouter = { replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockId = 'sentadilla';
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: mockId }),
  // Al subir "mockVisitas" y volver a dibujar, es como si la pantalla se enfocara otra vez.
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual('react').useEffect(efecto, [efecto, mockVisitas]),
}));
let mockVisitas = 0;

jest.mock('expo-video', () => {
  const { Text } = jest.requireActual('react-native');
  return { useVideoPlayer: () => ({ play: () => {} }), VideoView: () => <Text>reproductor</Text> };
});

const HOY = '2026-12-21';

async function abrir(id = 'sentadilla', repo = new RepositorioMemoria({ hoy: () => HOY })) {
  mockId = id;
  await repo.entrarComo('cliente');
  const vista = await render(pantalla(repo));
  // Simula salir a otra pestaña y regresar.
  async function regresar() {
    mockVisitas += 1;
    await vista.rerender(pantalla(repo));
  }
  return Object.assign(repo, { regresar });
}

function pantalla(repo: RepositorioMemoria) {
  return (
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Ejercicio />
    </ProveedorApp>
  );
}

async function guardar(peso: string, reps: string) {
  await fireEvent.changeText(await screen.findByLabelText('Peso (kg)'), peso);
  await fireEvent.changeText(screen.getByLabelText('Repeticiones'), reps);
  await fireEvent.press(screen.getByText('Guardar'));
}

beforeEach(() => jest.clearAllMocks());

test('muestra los pasos y el lugar del video', async () => {
  await abrir();
  expect(await screen.findByText('Sentadilla con barra')).toBeOnTheScreen();
  expect(screen.getByText('Barra apoyada en la parte alta de la espalda.')).toBeOnTheScreen();
  expect(screen.getAllByText(/^[1-4]$/)).toHaveLength(4);
  expect(screen.getByText('Aquí irá el video de este ejercicio')).toBeOnTheScreen();
});

test('con video muestra el reproductor', async () => {
  const datos = crearDatosDemo(HOY);
  datos.ejercicios.sentadilla.videoUrl = 'https://ejemplo.pe/sentadilla.mp4';
  await abrir('sentadilla', new RepositorioMemoria({ datos, hoy: () => HOY }));
  expect(await screen.findByText('reproductor')).toBeOnTheScreen();
  expect(screen.queryByText('Aquí irá el video de este ejercicio')).toBeNull();
});

test('guarda el peso y las repeticiones', async () => {
  const repo = await abrir();
  await guardar('55', '8');
  expect(await screen.findByText('Guardado: 55 kg × 8')).toBeOnTheScreen();
  expect(await repo.miProgreso()).toContainEqual(
    expect.objectContaining({ ejercicioId: 'sentadilla', pesoKg: 55, reps: 8, fecha: HOY }),
  );
});

test('al regresar a la pantalla las casillas y el aviso empiezan vacíos', async () => {
  const repo = await abrir();
  await guardar('55', '8');
  expect(await screen.findByText('Guardado: 55 kg × 8')).toBeOnTheScreen();
  await repo.regresar();
  expect(screen.queryByText('Guardado: 55 kg × 8')).toBeNull();
  expect(screen.getByLabelText('Peso (kg)')).toHaveDisplayValue('');
  expect(screen.getByLabelText('Repeticiones')).toHaveDisplayValue('');
});

test('acepta la coma decimal', async () => {
  await abrir();
  await guardar('52,5', '8');
  expect(await screen.findByText('Guardado: 52.5 kg × 8')).toBeOnTheScreen();
});

test.each([
  ['', '8'],
  ['55', '0'],
  ['55', ''],
  ['abc', '8'],
  ['55', '2.5'],
])('con peso "%s" y repeticiones "%s" avisa y no guarda', async (peso, reps) => {
  const repo = await abrir();
  const antes = (await repo.miProgreso()).length;
  await guardar(peso, reps);
  expect(await screen.findByText('Escribe el peso y las repeticiones')).toBeOnTheScreen();
  expect(await repo.miProgreso()).toHaveLength(antes);
});

test('si falla al guardar muestra el mensaje', async () => {
  const repo = new RepositorioMemoria({ hoy: () => HOY });
  jest.spyOn(repo, 'guardarProgreso').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir('sentadilla', repo);
  await guardar('55', '8');
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
});

test('si al guardar el gym está suspendido va a suspendido', async () => {
  const repo = new RepositorioMemoria({ hoy: () => HOY });
  jest
    .spyOn(repo, 'guardarProgreso')
    .mockRejectedValue(new ErrorApp('suspendido', 'El servicio está suspendido'));
  await abrir('sentadilla', repo);
  await guardar('55', '8');
  expect(mockRouter.replace).toHaveBeenCalledWith('/suspendido');
});

test('un ejercicio que no existe no deja la pantalla en blanco', async () => {
  await abrir('no-existe');
  expect(await screen.findByText('Ese ejercicio no existe')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Volver'));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('dos pasos con el mismo texto salen los dos, sin avisos de claves', async () => {
  const avisos = jest.spyOn(console, 'error').mockImplementation(() => {});
  const datos = crearDatosDemo(HOY);
  datos.ejercicios.sentadilla.pasos = ['Respira.', 'Baja.', 'Respira.'];
  await abrir('sentadilla', new RepositorioMemoria({ datos, hoy: () => HOY }));
  expect(await screen.findAllByText('Respira.')).toHaveLength(2);
  const claves = avisos.mock.calls.filter((c) => String(c[0]).includes('same key'));
  avisos.mockRestore();
  expect(claves).toEqual([]);
});
