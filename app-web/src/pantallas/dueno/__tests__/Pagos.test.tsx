// Pruebas de la pantalla de pagos del dueño, con datos en memoria y "hoy" fijo.

import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ProveedorApp } from '../../../datos/ContextoApp';
import { crearDatosDemo } from '../../../datos/datosDemo';
import { ErrorApp } from '../../../datos/errores';
import { RepositorioMemoria } from '../../../datos/memoria';
import { sumarDias } from '../../../dominio/fechas';
import { agruparClientes } from '../../../dominio/membresia';
import { colores } from '../../../tema';
import Pagos from '../Pagos';

const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) => jest.requireActual('react').useEffect(efecto, [efecto]),
}));

const HOY = '2026-12-21';

function crearRepo() {
  return new RepositorioMemoria({ datos: crearDatosDemo(HOY), hoy: () => HOY });
}

async function abrir(repo = crearRepo()) {
  await repo.entrarComo('dueno');
  await render(
    <ProveedorApp repo={repo} hoy={() => HOY}>
      <Pagos />
    </ProveedorApp>,
  );
  return repo;
}

const grupo = (nombre: string) => screen.getByRole('button', { name: new RegExp(`${nombre}$`) });
const fila = (id: string) => within(screen.getByTestId(`cliente-${id}`));
const pagoHoy = (id: string) => fireEvent.press(fila(id).getByText('Pagó hoy'));
const venceDe = async (repo: RepositorioMemoria, id: string) =>
  (await repo.clientesDelGym()).find((c) => c.id === id)?.vence;

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.useRealTimers());

test('cuenta los tres grupos, dice cuánto te deben y muestra los vencidos', async () => {
  await abrir();
  const clientes = crearDatosDemo(HOY).clientes;
  const { vencidos, porVencer, alDia } = agruparClientes(clientes, HOY);

  expect(await screen.findByText('Te deben S/ 210')).toBeOnTheScreen();
  expect(within(grupo('Vencidos')).getByText(String(vencidos.length))).toBeOnTheScreen();
  expect(within(grupo('Vencen esta semana')).getByText(String(porVencer.length))).toBeOnTheScreen();
  expect(within(grupo('Al día')).getByText(String(alDia.length))).toBeOnTheScreen();
  expect(grupo('Vencidos').props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByText('José Torres')).toBeOnTheScreen();
  expect(screen.getByText('Carlos Huamán')).toBeOnTheScreen();
  expect(screen.queryByText('María Quispe')).toBeNull();
});

test('los grupos llevan el color de su estado y el amarillo con texto oscuro', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  const colorDe = (nombre: string) => StyleSheet.flatten(grupo(nombre).props.style).backgroundColor;
  expect(colorDe('Vencidos')).toBe(colores.mal);
  expect(colorDe('Vencen esta semana')).toBe(colores.aviso);
  expect(colorDe('Al día')).toBe(colores.ok);
  const texto = within(grupo('Vencen esta semana')).getByText('Vencen esta semana');
  expect(StyleSheet.flatten(texto.props.style).color).toBe(colores.tinta);
});

test('buscar encuentra por nombre sin importar el grupo ni las tildes', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  await fireEvent.changeText(screen.getByLabelText('Buscar cliente'), 'mar');
  expect(screen.getByText('María Quispe')).toBeOnTheScreen();
  expect(screen.queryByText('Carlos Huamán')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Buscar cliente'), 'HUAMAN');
  expect(screen.getByText('Carlos Huamán')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Buscar cliente'), 'zzz');
  expect(screen.getByText('No hay nadie con ese nombre')).toBeOnTheScreen();
});

test('"Pagó hoy" cambia la fila, pasa al cliente a Al día y "Deshacer" lo devuelve', async () => {
  const repo = await abrir();
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');

  // La fila se queda donde estaba, pero ya como pagada.
  expect(fila('c2').getByText('Pagó hoy S/ 70')).toBeOnTheScreen();
  expect(fila('c2').getByText('Deshacer')).toBeOnTheScreen();
  expect(fila('c2').queryByText('Pagó hoy')).toBeNull();
  expect(screen.getByText('Te deben S/ 140')).toBeOnTheScreen();
  expect(within(grupo('Vencidos')).getByText('2')).toBeOnTheScreen();
  expect(within(grupo('Al día')).getByText('6')).toBeOnTheScreen();
  await fireEvent.press(grupo('Al día'));
  expect(screen.getByTestId('cliente-c2')).toBeOnTheScreen();

  await fireEvent.press(fila('c2').getByText('Deshacer'));
  expect(screen.queryByTestId('cliente-c2')).toBeNull();
  await fireEvent.press(grupo('Vencidos'));
  expect(fila('c2').getByText('Pagó hoy')).toBeOnTheScreen();
  expect(fila('c2').getByText('Venció hace 4 días')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 210')).toBeOnTheScreen();
  expect(screen.queryByText('Deshacer')).toBeNull();
  expect(await venceDe(repo, 'c2')).toBe(sumarDias(HOY, -4));
});

test('"Deshacer" se queda en la fila: no desaparece con el tiempo ni al cambiar de grupo', async () => {
  jest.useFakeTimers();
  await abrir();
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await act(async () => jest.advanceTimersByTime(60000));
  await fireEvent.press(grupo('Al día'));
  await fireEvent.press(grupo('Vencidos'));
  expect(fila('c2').getByText('Deshacer')).toBeOnTheScreen();
});

test('quien ya pagó hoy sale así desde el inicio; un pago anulado no cuenta', async () => {
  const repo = crearRepo();
  await repo.entrarComo('dueno');
  await repo.registrarPago('c2');
  const anulado = await repo.registrarPago('c5');
  await repo.anularPago(anulado.id);
  await abrir(repo);
  await screen.findByText('Te deben S/ 140');
  expect(fila('c2').getByText('Pagó hoy S/ 70')).toBeOnTheScreen();
  expect(fila('c2').getByText('Deshacer')).toBeOnTheScreen();
  expect(fila('c5').getByText('Pagó hoy')).toBeOnTheScreen();
  expect(fila('c5').queryByText('Deshacer')).toBeNull();
});

test('dos toques seguidos registran un solo pago', async () => {
  const repo = crearRepo();
  // El pago de c2 se responde a mano, cuando lo pide la prueba.
  const pago = {
    id: 'pago-c2',
    clienteId: 'c2',
    nombreCliente: 'Carlos Huamán',
    monto: 70,
    fecha: HOY,
    venceAntes: sumarDias(HOY, -4),
    venceDespues: sumarDias(HOY, 30),
    anulado: false,
  };
  let terminar = () => {};
  const registrar = jest.spyOn(repo, 'registrarPago').mockReturnValue(
    new Promise((resolver) => {
      terminar = () => resolver(pago);
    }),
  );
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await pagoHoy('c2');
  await pagoHoy('c5');
  expect(registrar).toHaveBeenCalledTimes(1);
  await act(async () => terminar());
  expect(fila('c2').getByText('Pagó hoy S/ 70')).toBeOnTheScreen();
});

test('dos toques en el mismo instante registran un solo pago', async () => {
  const repo = crearRepo();
  const registrar = jest.spyOn(repo, 'registrarPago');
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  // Se llama dos veces al toque antes de que la pantalla se vuelva a dibujar.
  const boton = fila('c2').getByRole('button', { name: 'Pagó hoy' });
  await act(async () => {
    boton.props.onClick({});
    boton.props.onClick({});
  });
  expect(registrar).toHaveBeenCalledTimes(1);
});

test('si el pago falla muestra el mensaje y la lista no cambia', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'registrarPago').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByTestId('cliente-c2')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 210')).toBeOnTheScreen();
  expect(screen.queryByText('Deshacer')).toBeNull();
});

test('si "Deshacer" falla muestra el mensaje y se puede reintentar', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'anularPago').mockRejectedValueOnce(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await fireEvent.press(screen.getByText('Deshacer'));
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 140')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Deshacer'));
  expect(screen.getByText('Te deben S/ 210')).toBeOnTheScreen();
  expect(screen.queryByText('No hay conexión')).toBeNull();
});

test('si se pierde la respuesta de "Deshacer", vuelve a pedir la lista y quita "Deshacer"', async () => {
  const repo = crearRepo();
  const real = repo.anularPago.bind(repo);
  jest.spyOn(repo, 'anularPago').mockImplementation(async (id) => {
    await real(id);
    throw new ErrorApp('red', 'No hay conexión');
  });
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await fireEvent.press(screen.getByText('Deshacer'));
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 210')).toBeOnTheScreen();
  expect(screen.getByTestId('cliente-c2')).toBeOnTheScreen();
  expect(screen.queryByText('Deshacer')).toBeNull();
});

test('si el pago ya no es el último, "Deshacer" trae la lista al día', async () => {
  const repo = await abrir();
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await repo.registrarPago('c2'); // desde otro celular
  const pedir = jest.spyOn(repo, 'clientesDelGym');
  const pedirPagos = jest.spyOn(repo, 'pagos');
  await fireEvent.press(screen.getByText('Deshacer'));
  expect(
    screen.getByText('Ese pago ya no es el último de este cliente. Revisa la lista.'),
  ).toBeOnTheScreen();
  expect(pedir).toHaveBeenCalled();
  expect(pedirPagos).toHaveBeenCalledWith(HOY, HOY);
  // La lista nueva trae el otro pago de hoy: ese sí se puede deshacer.
  await fireEvent.press(fila('c2').getByText('Deshacer'));
  expect(await venceDe(repo, 'c2')).toBe(sumarDias(HOY, 30));
});

test('lleva a "Nuevo cliente" y al QR de la entrada', async () => {
  await abrir();
  await fireEvent.press(await screen.findByText('Nuevo cliente'));
  expect(mockRouter.push).toHaveBeenCalledWith('/dueno/nuevo-cliente');
  await fireEvent.press(screen.getByText('QR de la entrada'));
  expect(mockRouter.push).toHaveBeenCalledWith('/dueno/qr');
});

test('cerrar sesión sale y va al login', async () => {
  const repo = await abrir();
  await fireEvent.press(await screen.findByText('Cerrar sesión'));
  expect(mockRouter.replace).toHaveBeenCalledWith('/login');
  expect(await repo.sesionActual()).toBeNull();
});

test('si no se pueden pedir los datos muestra el mensaje y se puede salir', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'clientesDelGym').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  expect(await screen.findByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Cerrar sesión')).toBeOnTheScreen();
});

const barra = () => within(screen.getByTestId('barra-fija'));
const lista = () => within(screen.getByTestId('desplazable'));
const buscar = (texto: string) =>
  fireEvent.changeText(screen.getByLabelText('Buscar cliente'), texto);

test('"Nuevo cliente" va en una barra fija y "Deshacer" en la fila', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  expect(barra().getByText('Nuevo cliente')).toBeOnTheScreen();
  expect(lista().queryByText('Nuevo cliente')).toBeNull();
  await pagoHoy('c2');
  expect(lista().getByText('Deshacer')).toBeOnTheScreen();
  expect(barra().queryByText('Deshacer')).toBeNull();
});

test('el error del pago también va en la barra fija', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'registrarPago').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  expect(barra().getByText('No hay conexión')).toBeOnTheScreen();
  expect(lista().queryByText('No hay conexión')).toBeNull();
});

// El servidor guarda el pago, pero la respuesta se pierde.
function perderRespuesta(repo: RepositorioMemoria) {
  const real = repo.registrarPago.bind(repo);
  jest.spyOn(repo, 'registrarPago').mockImplementation(async (id) => {
    await real(id);
    throw new ErrorApp('red', 'No hay conexión');
  });
}

test('si se pierde la respuesta, vuelve a pedir la lista y muestra la fecha nueva', async () => {
  const repo = crearRepo();
  perderRespuesta(repo);
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 140')).toBeOnTheScreen();
  expect(fila('c2').getByText('Pagó hoy S/ 70')).toBeOnTheScreen();
  expect(fila('c2').queryByText('Pagó hoy')).toBeNull();
});

test('si tampoco se puede volver a pedir la lista, pide revisar antes de reintentar', async () => {
  const repo = crearRepo();
  perderRespuesta(repo);
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  jest.spyOn(repo, 'clientesDelGym').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await pagoHoy('c2');
  expect(
    screen.getByText(
      'No se pudo confirmar el pago. Revisa la fecha del cliente antes de volver a intentarlo.',
    ),
  ).toBeOnTheScreen();
});

test('el cliente que pagó hoy tampoco se puede cobrar al buscarlo', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  await buscar('huaman');
  expect(fila('c2').getByText('Deshacer')).toBeOnTheScreen();
  expect(fila('c2').queryByText('Pagó hoy')).toBeNull();
});

test('tocar un grupo durante una búsqueda limpia la búsqueda y muestra el grupo', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  await buscar('mar');
  await fireEvent.press(grupo('Vencidos'));
  expect(screen.getByLabelText('Buscar cliente').props.value).toBe('');
  expect(screen.getByText('Carlos Huamán')).toBeOnTheScreen();
  expect(screen.queryByText('María Quispe')).toBeNull();
});

test('si falla un segundo pago, se conserva "Deshacer" del anterior', async () => {
  const repo = await abrir();
  await screen.findByText('Te deben S/ 210');
  await pagoHoy('c2');
  jest.spyOn(repo, 'registrarPago').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await pagoHoy('c5');
  expect(screen.getByText('No hay conexión')).toBeOnTheScreen();
  await fireEvent.press(fila('c2').getByText('Deshacer'));
  expect(await venceDe(repo, 'c2')).toBe(sumarDias(HOY, -4));
});

test('pagar A y luego B: cada "Deshacer" devuelve solo el suyo', async () => {
  const repo = await abrir();
  await screen.findByText('Te deben S/ 210');
  const antesB = await venceDe(repo, 'c5');
  await pagoHoy('c2');
  await pagoHoy('c5');
  await fireEvent.press(fila('c5').getByText('Deshacer'));
  expect(await venceDe(repo, 'c5')).toBe(antesB);
  expect(await venceDe(repo, 'c2')).toBe(sumarDias(HOY, 30));
  expect(fila('c2').getByText('Deshacer')).toBeOnTheScreen();
  expect(fila('c5').getByText('Pagó hoy')).toBeOnTheScreen();
});

test('"Dar de baja" pide confirmar dentro de la fila y "Cancelar" no cambia nada', async () => {
  const repo = crearRepo();
  const baja = jest.spyOn(repo, 'darDeBaja');
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await fireEvent.press(fila('c2').getByText('Dar de baja'));
  expect(fila('c2').getByText('¿Dar de baja a Carlos Huamán? Ya no saldrá en tu lista.')).toBeOnTheScreen();
  await fireEvent.press(fila('c2').getByText('Cancelar'));
  expect(fila('c2').queryByText('Sí, dar de baja')).toBeNull();
  expect(baja).not.toHaveBeenCalled();
});

test('confirmar la baja lo saca de la lista y de "Te deben"', async () => {
  const repo = await abrir();
  await screen.findByText('Te deben S/ 210');
  await fireEvent.press(fila('c2').getByText('Dar de baja'));
  await fireEvent.press(fila('c2').getByText('Sí, dar de baja'));
  expect(screen.queryByTestId('cliente-c2')).toBeNull();
  expect(screen.getByText('Te deben S/ 140')).toBeOnTheScreen();
  expect((await repo.clientesDelGym()).map((c) => c.id)).not.toContain('c2');
});

test('si la baja falla muestra el mensaje y el cliente sigue', async () => {
  const repo = crearRepo();
  jest.spyOn(repo, 'darDeBaja').mockRejectedValue(new ErrorApp('red', 'No hay conexión'));
  await abrir(repo);
  await screen.findByText('Te deben S/ 210');
  await fireEvent.press(fila('c2').getByText('Dar de baja'));
  await fireEvent.press(fila('c2').getByText('Sí, dar de baja'));
  expect(barra().getByText('No hay conexión')).toBeOnTheScreen();
  expect(screen.getByTestId('cliente-c2')).toBeOnTheScreen();
  expect(screen.getByText('Te deben S/ 210')).toBeOnTheScreen();
});

test('con 2 vencidos y mensualidad 70 el encabezado dice "Te deben S/ 140"', async () => {
  const datos = crearDatosDemo(HOY);
  datos.clientes = datos.clientes.filter((c) => c.id !== 'c9');
  datos.pagos = datos.pagos.filter((p) => p.clienteId !== 'c9');
  await abrir(new RepositorioMemoria({ datos, hoy: () => HOY }));
  expect(await screen.findByText('Te deben S/ 140')).toBeOnTheScreen();
  expect(screen.getByText('Gym Fuerza Barrio')).toBeOnTheScreen();
  expect(screen.getByText('Lunes 21 de diciembre')).toBeOnTheScreen();
});

test('el grupo elegido lleva un aro oscuro y al buscar no hay ninguno elegido', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  const aro = (nombre: string) => StyleSheet.flatten(grupo(nombre).props.style).boxShadow;
  expect(aro('Vencidos')).toContain(colores.tinta);
  expect(aro('Al día')).toBeUndefined();
  await buscar('jose');
  expect(screen.getByText('José Torres')).toBeOnTheScreen();
  for (const nombre of ['Vencidos', 'Vencen esta semana', 'Al día']) {
    expect(grupo(nombre).props.accessibilityState).toEqual({ selected: false });
    expect(aro(nombre)).toBeUndefined();
  }
});

test('cada fila dice cuánto falta o hace cuánto venció', async () => {
  await abrir();
  await screen.findByText('Te deben S/ 210');
  expect(fila('c9').getByText('Venció hace 1 día')).toBeOnTheScreen();
  await fireEvent.press(grupo('Vencen esta semana'));
  expect(fila('c8').getByText('Vence hoy')).toBeOnTheScreen();
  expect(fila('c3').getByText('Le quedan 2 días')).toBeOnTheScreen();
});

test('"Ver pagos" lleva al historial', async () => {
  await abrir();
  await fireEvent.press(await screen.findByText('Ver pagos'));
  expect(mockRouter.push).toHaveBeenCalledWith('/dueno/pagos');
});
