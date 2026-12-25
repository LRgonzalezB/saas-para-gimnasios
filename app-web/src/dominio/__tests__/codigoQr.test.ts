// Pruebas del código de la puerta: el escrito a mano y el de un gym nuevo.

import { codigoEscrito, generarCodigoQr } from '../contacto';

test.each(['  FUERZA24 ', 'fuerza24', ' GYMAPP:ENTRADA:Fuerza24 '])(
  'codigoEscrito("%s") da el texto completo del QR',
  (texto) => {
    expect(codigoEscrito(texto)).toBe('gymapp:entrada:fuerza24');
  },
);

test('generarCodigoQr da 8 caracteres del mismo alfabeto que el servidor', () => {
  expect(generarCodigoQr(() => 0)).toBe('aaaaaaaa');
  expect(generarCodigoQr(() => 0.999)).toBe('99999999');
  expect(generarCodigoQr()).toMatch(/^[abcdefghjkmnpqrstuvwxyz23456789]{8}$/);
});
