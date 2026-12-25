// Comprueba los colores del tema y los valores fijos de la configuración.
import { DIAS_MENSUALIDAD, PREFIJO_QR } from '../config';
import { altoBoton, colores, letras, radio } from '../tema';

test('los colores del tema son los del estilo aprobado', () => {
  expect(colores).toEqual({
    marca: '#1F3FD6',
    ok: '#12793C',
    mal: '#C8201A',
    aviso: '#FFC21A',
    fondo: '#FFFFFF',
    panel: '#EEF1F6',
    tinta: '#10131C',
    suave: '#525B70',
    linea: '#D3D9E5',
  });
});

test('botones, tarjetas y letras del estilo aprobado', () => {
  expect(radio).toEqual({ boton: 10, tarjeta: 16 });
  expect(altoBoton).toBe(56);
  expect(letras.normal).toBe('Barlow_400Regular');
  expect(letras.titulo).toBe('BarlowCondensed_700Bold');
});

test('la mensualidad dura 30 días', () => {
  expect(DIAS_MENSUALIDAD).toBe(30);
});

test('el QR de entrada usa el prefijo de la app', () => {
  expect(PREFIJO_QR).toBe('gymapp:entrada:');
});
