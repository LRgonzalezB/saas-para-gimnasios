// Pruebas del gráfico de línea: puntos tocables, punto elegido y fechas.

import { fireEvent, render, screen } from '@testing-library/react-native';

import { diaYMes, fechaCorta } from '../../dominio/fechas';
import { GraficoLinea } from '../GraficoLinea';

const puntos = [
  { id: 'p1', fecha: '2026-12-07', kg: 40 },
  { id: 'p2', fecha: '2026-12-14', kg: 45 },
  { id: 'p3', fecha: '2026-12-21', kg: 50 },
];

const etiqueta = (p: { fecha: string; kg: number }) => `${diaYMes(p.fecha)}: ${p.kg} kilos`;

test('cada punto se puede tocar y empieza elegido el último', async () => {
  await render(<GraficoLinea puntos={puntos} />);
  expect(screen.getAllByRole('button')).toHaveLength(3);
  expect(screen.getByRole('button', { name: etiqueta(puntos[2]) })).toBeSelected();
  expect(screen.getByTestId('peso-elegido')).toHaveTextContent('50 kg');
  await fireEvent.press(screen.getByRole('button', { name: etiqueta(puntos[0]) }));
  expect(screen.getByRole('button', { name: etiqueta(puntos[0]) })).toBeSelected();
  expect(screen.getByTestId('peso-elegido')).toHaveTextContent('40 kg');
});

test('dibuja la línea y dice desde y hasta cuándo', async () => {
  await render(<GraficoLinea puntos={puntos} />);
  expect(screen.getByTestId('linea', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('7 dic, 40 kg')).toBeOnTheScreen();
  expect(screen.getByText(fechaCorta('2026-12-21'))).toBeOnTheScreen();
});

test('con un solo registro muestra el punto sin línea', async () => {
  await render(<GraficoLinea puntos={[puntos[0]]} />);
  expect(screen.queryByTestId('linea', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByTestId('punto', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('peso-elegido')).toHaveTextContent('40 kg');
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

test('solo dibuja los que caben con un toque cómodo, los más recientes', async () => {
  const muchos = Array.from({ length: 12 }, (_, i) => ({
    id: `m${i}`,
    fecha: `2026-12-${String(i + 1).padStart(2, '0')}`,
    kg: 20 + i,
  }));
  await render(<GraficoLinea puntos={muchos} />);
  const medir = (width: number) =>
    fireEvent(screen.getByTestId('grafico'), 'layout', { nativeEvent: { layout: { width } } });
  await medir(500);
  expect(screen.getAllByRole('button')).toHaveLength(8);
  await medir(270);
  expect(screen.getAllByRole('button')).toHaveLength(6);
  expect(screen.getByRole('button', { name: etiqueta(muchos[11]) })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: etiqueta(muchos[5]) })).toBeNull();
});

test('al cambiar el ancho sigue elegido el mismo registro', async () => {
  const muchos = Array.from({ length: 12 }, (_, i) => ({
    id: `m${i}`,
    fecha: `2026-12-${String(i + 1).padStart(2, '0')}`,
    kg: 20 + i,
  }));
  await render(<GraficoLinea puntos={muchos} />);
  const medir = (width: number) =>
    fireEvent(screen.getByTestId('grafico'), 'layout', { nativeEvent: { layout: { width } } });
  await medir(500);
  await fireEvent.press(screen.getByRole('button', { name: etiqueta(muchos[8]) }));
  await medir(270);
  expect(screen.getByRole('button', { name: etiqueta(muchos[8]) })).toBeSelected();
  expect(screen.getByTestId('peso-elegido')).toHaveTextContent('28 kg');
});
