// Pruebas de "Subir video" del super admin, con datos en memoria.

import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { elegirArchivo } from '../../../datos/elegirArchivo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import SubirVideo from '../SubirVideo';

const mockRouter = { replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));
jest.mock('expo-video', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useVideoPlayer: (url: string) => ({ url, play: () => {} }),
    VideoView: ({ player }: { player: { url: string } }) => <Text>reproductor {player.url}</Text>,
  };
});
jest.mock('../../../datos/elegirArchivo', () => ({ elegirArchivo: jest.fn() }));

const HOY = '2026-12-21';
const MP4 = { type: 'video/mp4', size: 1000 } as File;
const elegir = jest.mocked(elegirArchivo);

async function abrir(repo = new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY })) {
  await repo.entrarComo('superadmin');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <SubirVideo />
    </ProveedorApp>,
  );
  await screen.findByText('Este ejercicio no tiene video');
  return repo;
}

async function elegirEjercicio(nombre: string) {
  await fireEvent.press(screen.getByLabelText('Ejercicio'));
  await fireEvent.press(screen.getByRole('button', { name: nombre }));
}

beforeEach(() => {
  jest.clearAllMocks();
  elegir.mockResolvedValue(MP4);
});

test('elige ejercicio, sube el video y queda publicado', async () => {
  const repo = await abrir();
  expect(screen.getByText('Graba de 10 a 20 segundos, sin sonido.')).toBeOnTheScreen();
  expect(screen.getByText('Sale en todos los gimnasios.')).toBeOnTheScreen();
  await elegirEjercicio('Sentadilla con barra');
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(await screen.findByText('Video publicado')).toBeOnTheScreen();
  expect(screen.getByText('Tus clientes ya lo ven en Sentadilla con barra.')).toBeOnTheScreen();
  expect(screen.getByText('Cambiar video')).toBeOnTheScreen();
  expect((await repo.videos(null)).sentadilla).toContain('memoria://videos/comun/sentadilla-');
  // Otro ejercicio sigue sin video.
  await elegirEjercicio('Prensa de piernas');
  expect(screen.getByText('Este ejercicio no tiene video')).toBeOnTheScreen();
});

test('"Solo un gym" muestra los gyms y sube solo para el elegido', async () => {
  const repo = await abrir();
  await elegirEjercicio('Sentadilla con barra');
  const [primero, segundo] = await repo.gimnasios();
  expect(screen.queryByRole('radio', { name: primero.nombre })).toBeNull();

  await fireEvent.press(screen.getByText('Solo un gym'));
  expect(screen.getByRole('radio', { name: primero.nombre })).toBeOnTheScreen();
  // Sin elegir gym no se sube nada.
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(elegir).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('radio', { name: segundo.nombre }));
  expect(screen.getByText(`Sale solo en ${segundo.nombre}, con su máquina.`)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(await screen.findByText('Video publicado')).toBeOnTheScreen();
  expect(Object.keys(await repo.videos(segundo.id))).toEqual(['sentadilla']);
  expect(await repo.videos(null)).toEqual({});
  // En "todos" ese ejercicio sigue sin video.
  await fireEvent.press(screen.getByText('Todos los gyms'));
  expect(await screen.findByText('Este ejercicio no tiene video')).toBeOnTheScreen();
});

test('"Ver como cliente" muestra el reproductor con el video publicado', async () => {
  const repo = await abrir();
  await elegirEjercicio('Sentadilla con barra');
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  await screen.findByText('Video publicado');
  expect(screen.queryByText(/^reproductor/)).toBeNull();
  await fireEvent.press(screen.getByText('Ver como cliente'));
  const url = (await repo.videos(null)).sentadilla;
  expect(screen.getByText(`reproductor ${url}`)).toBeOnTheScreen();
});

test('si no elige archivo no pasa nada', async () => {
  const repo = await abrir();
  const subir = jest.spyOn(repo, 'subirVideo');
  elegir.mockResolvedValue(null);
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(subir).not.toHaveBeenCalled();
});

test('un archivo que no sirve muestra el mensaje', async () => {
  await abrir();
  elegir.mockResolvedValue({ type: 'image/png', size: 1000 } as File);
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(
    await screen.findByText('El video debe ser MP4, WebM o MOV y pesar menos de 50 MB.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Este ejercicio no tiene video')).toBeOnTheScreen();
});

test('si se pierde la respuesta vuelve a pedir los videos', async () => {
  const repo = new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
  const real = repo.subirVideo.bind(repo);
  jest.spyOn(repo, 'subirVideo').mockImplementation(async (...args) => {
    await real(...args);
    throw new ErrorApp('red', 'No hay conexión');
  });
  await abrir(repo);
  await fireEvent.press(screen.getByText('Grabar o elegir video'));
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Video publicado')).toBeOnTheScreen();
});

test('"Volver" regresa', async () => {
  await abrir();
  await fireEvent.press(screen.getByLabelText('Volver'));
  expect(mockRouter.back).toHaveBeenCalled();
});
