// Pruebas de la entrada con QR: cámara, código escrito y el pase verde o rojo.

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import Entrada from '../Entrada';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
let mockEntrar: () => void | (() => void);
let mockSalir: void | (() => void);
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(() => {
      mockEntrar = efecto;
      mockSalir = efecto();
      return mockSalir;
    }, [efecto]),
}));

// Cámara falsa: la prueba decide el permiso y "escanea" llamando a sus props.
let mockPermiso: { granted: boolean } | null;
const mockPedirPermiso = jest.fn();
let mockCamara: {
  onBarcodeScanned: (r: { data: string }) => void;
  onMountError: () => void;
  barcodeScannerSettings: unknown;
};
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [mockPermiso, mockPedirPermiso],
  CameraView: (props: typeof mockCamara) => {
    mockCamara = props;
    const { View } = jest.requireActual('react-native');
    return jest.requireActual('react').createElement(View, { testID: 'camara' });
  },
}));

const HOY = '2026-12-21';
const ETIQUETA = '¿No lo lee? Escribe el código que está debajo del QR';
const QR = 'gymapp:entrada:fuerza24';

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

async function abrir(repo = crearRepo(), clienteId = 'c1') {
  await repo.entrarComo('cliente', clienteId);
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Entrada />
    </ProveedorApp>,
  );
  return repo;
}

async function escanear(...textos: string[]) {
  await act(async () => textos.forEach((data) => mockCamara.onBarcodeScanned({ data })));
}

async function escribir(codigo: string) {
  await fireEvent.changeText(screen.getByLabelText(ETIQUETA), codigo);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPermiso = { granted: true };
});

describe('la pantalla', () => {
  test('tiene los textos del diseño', async () => {
    await abrir();
    expect(screen.getByRole('header', { name: 'Apunta al QR de la puerta' })).toBeOnTheScreen();
    expect(screen.getByText('Se marca solo, no tienes que tocar nada.')).toBeOnTheScreen();
    expect(screen.getByText(ETIQUETA)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  });

  test('"Cerrar" vuelve al inicio', async () => {
    await abrir();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/cliente/inicio');
  });

  test('el código escrito se manda como el texto completo del QR', async () => {
    const repo = crearRepo();
    const registrar = jest.spyOn(repo, 'registrarEntrada');
    await abrir(repo);
    await escribir('  FUERZA24 ');
    expect(registrar).toHaveBeenCalledWith('gymapp:entrada:fuerza24');
  });
});

describe('con la cámara', () => {
  test('escanear el QR del gym deja entrar y registra la asistencia', async () => {
    await abrir();
    expect(mockCamara.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
    await escanear(QR);
    expect(screen.getByText('Puede entrar')).toBeOnTheScreen();
    expect(screen.getByText('Lucía Ramos')).toBeOnTheScreen();
    expect(screen.getByText('Le quedan 12 días')).toBeOnTheScreen();
    expect(screen.getByText('Asistencia registrada')).toBeOnTheScreen();
    expect(screen.queryByTestId('camara')).toBeNull();
  });

  test('solo procesa el primer código hasta tocar "Escanear otra vez"', async () => {
    const repo = crearRepo();
    const registrar = jest.spyOn(repo, 'registrarEntrada');
    await abrir(repo);
    await escanear(QR, QR);
    expect(registrar).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Escanear otra vez'));
    await escanear(QR);
    expect(registrar).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Ya registró su entrada hoy')).toBeOnTheScreen();
  });

  test('un QR cualquiera o de otro gym sale en rojo', async () => {
    await abrir();
    await escanear('https://ejemplo.com');
    expect(screen.getByText('Este no es el QR del gimnasio')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Escanear otra vez'));
    await escanear('gymapp:entrada:boxnorte');
    expect(screen.getByText('Este QR es de otro gimnasio')).toBeOnTheScreen();
  });

  test('si la cámara no abre lo dice y queda el código escrito', async () => {
    await abrir();
    await act(async () => mockCamara.onMountError());
    expect(
      screen.getByText('No se pudo abrir la cámara. Escribe el código que está debajo del QR.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('camara')).toBeNull();
    expect(screen.getByLabelText(ETIQUETA)).toBeOnTheScreen();
  });

  test('sin permiso lo pide y el código escrito sigue funcionando', async () => {
    mockPermiso = { granted: false };
    await abrir();
    expect(screen.getByText('Sin permiso para usar la cámara')).toBeOnTheScreen();
    expect(screen.queryByTestId('camara')).toBeNull();
    await fireEvent.press(screen.getByText('Dar permiso'));
    expect(mockPedirPermiso).toHaveBeenCalled();
    await escribir('fuerza24');
    expect(await screen.findByText('Puede entrar')).toBeOnTheScreen();
  });
});

describe('escribiendo el código', () => {
  test.each(['fuerza24', QR, '  FUERZA24 ', ' GYMAPP:ENTRADA:FUERZA24 '])('acepta "%s"', async (codigo) => {
    await abrir();
    await escribir(codigo);
    expect(await screen.findByText('Puede entrar')).toBeOnTheScreen();
  });

  test('un código equivocado sale en rojo', async () => {
    await abrir();
    await escribir('otro');
    expect(await screen.findByText('Este no es el QR del gimnasio')).toBeOnTheScreen();
  });

  test('con la casilla vacía no hace nada', async () => {
    const repo = crearRepo();
    const registrar = jest.spyOn(repo, 'registrarEntrada');
    await abrir(repo);
    await escribir('   ');
    expect(registrar).not.toHaveBeenCalled();
  });
});

describe('resultados y errores', () => {
  test('con la mensualidad vencida no puede entrar', async () => {
    await abrir(crearRepo(), 'c2');
    await escanear(QR);
    expect(screen.getByText('Mensualidad vencida')).toBeOnTheScreen();
    expect(screen.getByText(/^Venció el /)).toBeOnTheScreen();
    expect(screen.queryByText('Puede entrar')).toBeNull();
  });

  test('sin conexión muestra el mensaje y no repite el escaneo solo', async () => {
    const repo = crearRepo();
    const registrar = jest
      .spyOn(repo, 'registrarEntrada')
      .mockRejectedValueOnce(new ErrorApp('red', 'No hay conexión'));
    await abrir(repo);
    await escanear(QR);
    expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
    await escanear(QR);
    expect(registrar).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Escanear otra vez'));
    expect(screen.queryByText('No hay conexión')).toBeNull();
    await escanear(QR);
    expect(screen.getByText('Puede entrar')).toBeOnTheScreen();
  });

  test.each([
    ['como error', () => Promise.reject(new ErrorApp('suspendido', 'El servicio está suspendido'))],
    ['como resultado', () => Promise.resolve({ ok: false, motivo: 'suspendido' } as const)],
  ])('gym suspendido (%s) va a /suspendido', async (_, responder) => {
    const repo = crearRepo();
    jest.spyOn(repo, 'registrarEntrada').mockImplementation(responder);
    await abrir(repo);
    await escanear(QR);
    expect(mockRouter.replace).toHaveBeenCalledWith('/suspendido');
  });

  test('al salir apaga la cámara y al volver empieza de nuevo', async () => {
    await abrir();
    await escanear(QR);
    await act(async () => {
      mockSalir?.();
      mockEntrar();
    });
    expect(screen.queryByText('Puede entrar')).toBeNull();
    expect(screen.getByTestId('camara')).toBeOnTheScreen();
    await act(async () => {
      mockSalir = mockEntrar();
      mockSalir?.();
    });
    expect(screen.queryByTestId('camara')).toBeNull();
  });
});
