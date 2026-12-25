import { soles } from '../dinero';

test('soles escribe el dinero en soles y separa los miles con un espacio', () => {
  expect(soles(70)).toBe('S/ 70');
  expect(soles(6580)).toBe('S/ 6 580');
  expect(soles(1234567)).toBe('S/ 1 234 567');
  expect(soles(0)).toBe('S/ 0');
});

test('soles muestra céntimos solo si hay', () => {
  expect(soles(70.5)).toBe('S/ 70.50');
  expect(soles(1070.5)).toBe('S/ 1 070.50');
});
