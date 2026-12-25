// Pruebas del QR de la entrada que imprime el dueño.

import { render, screen } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import QrGimnasio from '../QrGimnasio';

// El router tiene que ser siempre el mismo objeto, como el de verdad.
const mockRouter = { replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

// QR falso: deja ver el texto que lleva dentro.
jest.mock('react-native-qrcode-svg', () => (props: { value: string }) => {
  const { View } = jest.requireActual('react-native');
  return jest.requireActual('react').createElement(View, { testID: 'qr', value: props.value });
});

const HOY = '2026-12-21';

async function abrir(repo = new RepositorioMemoria({ datos: crearDatosDemo(HOY) })) {
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo}>
      <QrGimnasio />
    </ProveedorApp>,
  );
}

test('muestra el QR del gym, la instrucción y el código escrito', async () => {
  await abrir();
  expect((await screen.findByTestId('qr')).props.value).toBe('gymapp:entrada:fuerza24');
  expect(screen.getByText('Imprime este código y pégalo en la entrada')).toBeOnTheScreen();
  expect(screen.getByText('fuerza24')).toBeOnTheScreen();
});

test('si no hay conexión muestra el mensaje', async () => {
  const repo = new RepositorioMemoria({ datos: crearDatosDemo(HOY) });
  jest.spyOn(repo, 'miGimnasio').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Volver')).toBeOnTheScreen();
});
