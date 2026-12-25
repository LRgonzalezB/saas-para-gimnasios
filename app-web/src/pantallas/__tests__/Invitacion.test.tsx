// Pruebas de la pantalla para entrar con un código de invitación.

import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ProveedorApp, useApp } from '../../datos/ContextoApp';
import { ErrorApp } from '../../datos/errores';
import { RepositorioMemoria } from '../../datos/memoria';
import Invitacion from '../Invitacion';

const mockRouter = { replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

function Sonda() {
  return <Text>{`rol: ${useApp().sesion?.rol ?? 'ninguno'}`}</Text>;
}

async function crearCuenta(repo: RepositorioMemoria, codigo: string) {
  await render(
    <ProveedorApp repo={repo}>
      <Invitacion />
      <Sonda />
    </ProveedorApp>,
  );
  await fireEvent.changeText(screen.getByLabelText('Código'), codigo);
  await fireEvent.changeText(screen.getByLabelText('Celular'), '987654321');
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secreta123');
  await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Pedro');
  await fireEvent.press(screen.getByText('Crear mi cuenta'));
}

beforeEach(() => jest.clearAllMocks());

test('con un código válido crea la cuenta de cliente y entra', async () => {
  const repo = new RepositorioMemoria();
  await repo.entrarComo('dueno');
  const { codigo } = await repo.invitarCliente('Pedro', '987654321');
  await repo.cerrarSesion();

  await crearCuenta(repo, codigo.toLowerCase());

  expect(await screen.findByText('rol: cliente')).toBeOnTheScreen();
  expect(mockRouter.replace).toHaveBeenCalledWith('/cliente/inicio');
});

test('un código inventado muestra el error', async () => {
  await crearCuenta(new RepositorioMemoria(), 'ZZZZZZ');
  expect(await screen.findByText('El código no es válido para este celular')).toBeOnTheScreen();
  expect(screen.getByText('rol: ninguno')).toBeOnTheScreen();
});

test('si el gym está suspendido va a la pantalla de suspendido', async () => {
  const repo = new RepositorioMemoria();
  jest
    .spyOn(repo, 'canjearInvitacion')
    .mockRejectedValue(new ErrorApp('suspendido', 'El servicio está suspendido'));
  await crearCuenta(repo, 'ABC234');
  expect(mockRouter.replace).toHaveBeenCalledWith('/suspendido');
});
