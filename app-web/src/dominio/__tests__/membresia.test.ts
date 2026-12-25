// Pruebas del estado de las mensualidades.
import {
  agruparClientes,
  deudaTotal,
  diasRestantes,
  nuevoVencimiento,
  situacion,
} from '../membresia';
import type { Cliente } from '../tipos';

const hoy = '2026-12-21';

function cliente(vence: string): Cliente {
  return { id: vence, gimnasioId: 'g1', nombre: 'Ana', celular: '987654321', vence, rutinaId: null };
}

// Desordenados a propósito, para comprobar que se ordenan.
const clientes = ['2027-01-15', '2026-12-20', '2026-12-28', '2026-12-10', '2026-12-21'].map(cliente);

test('diasRestantes es negativo si ya venció', () => {
  expect(diasRestantes('2026-12-29', hoy)).toBe(8);
  expect(diasRestantes('2026-12-17', hoy)).toBe(-4);
});

test('situacion: vence hoy o en 7 días es aviso', () => {
  expect(situacion('2026-12-21', hoy)).toEqual({ tipo: 'aviso', texto: 'Vence hoy' });
  expect(situacion('2026-12-22', hoy).texto).toBe('Le queda 1 día');
  expect(situacion('2026-12-28', hoy)).toEqual({ tipo: 'aviso', texto: 'Le quedan 7 días' });
});

test('situacion: con 8 días o más está al día', () => {
  expect(situacion('2026-12-29', hoy)).toEqual({ tipo: 'ok', texto: 'Le quedan 8 días' });
});

test('situacion: vencida', () => {
  expect(situacion('2026-12-20', hoy)).toEqual({ tipo: 'mal', texto: 'Venció hace 1 día' });
  expect(situacion('2026-12-17', hoy).texto).toBe('Venció hace 4 días');
});

test('nuevoVencimiento: vencido cuenta desde hoy, si no se suma al final', () => {
  expect(nuevoVencimiento('2026-12-17', hoy)).toBe('2027-01-20');
  expect(nuevoVencimiento('2026-12-25', hoy)).toBe('2027-01-24');
  expect(nuevoVencimiento('2026-12-21', hoy)).toBe('2027-01-20');
});

test('agruparClientes separa y ordena por días restantes', () => {
  const grupos = agruparClientes(clientes, hoy);
  expect(grupos.vencidos.map((c) => c.vence)).toEqual(['2026-12-10', '2026-12-20']);
  expect(grupos.porVencer.map((c) => c.vence)).toEqual(['2026-12-21', '2026-12-28']);
  expect(grupos.alDia.map((c) => c.vence)).toEqual(['2027-01-15']);
});

test('deudaTotal suma una mensualidad por cada vencido', () => {
  expect(deudaTotal(clientes, hoy, 70)).toBe(140);
});
