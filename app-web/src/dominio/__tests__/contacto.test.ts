// Pruebas del celular, el código de invitación, WhatsApp y el QR.
import {
  correoDeCelular,
  enlaceWhatsApp,
  generarCodigo,
  leerQrEntrada,
  normalizarCelular,
  textoQrEntrada,
} from '../contacto';

test.each(['987 654 321', '+51 987-654-321', '51987654321'])('acepta el celular %s', (texto) => {
  expect(normalizarCelular(texto)).toBe('987654321');
});

test.each(['87654321', '887654321', 'hola', ''])('rechaza el celular "%s"', (texto) => {
  expect(normalizarCelular(texto)).toBeNull();
});

test('correoDeCelular arma el correo interno', () => {
  expect(correoDeCelular('987654321')).toBe('987654321@usuarios.gymapp.local');
});

test('generarCodigo da 6 caracteres sin letras confusas', () => {
  expect(generarCodigo(() => 0)).toBe('AAAAAA');
  expect(generarCodigo()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
});

const mensajeDe = (enlace: string) => decodeURIComponent(enlace.split('?text=')[1]);

test('enlaceWhatsApp abre el chat y dice a qué página entrar', () => {
  const url = 'https://gym.example.com';
  const enlace = enlaceWhatsApp('987654321', 'K7P2QX', 'Gym Fuerza', url);
  expect(enlace.startsWith('https://wa.me/51987654321?text=')).toBe(true);
  expect(mensajeDe(enlace)).toBe(
    'Hola, te invito a Gym Fuerza en Gym App. Entra a https://gym.example.com/invitacion y escribe el código: K7P2QX',
  );
});

test('enlaceWhatsApp no duplica la barra si la dirección termina en "/"', () => {
  const enlace = enlaceWhatsApp('987654321', 'K7P2QX', 'Gym Fuerza', 'https://gym.example.com/');
  expect(mensajeDe(enlace)).toContain('Entra a https://gym.example.com/invitacion y');
});

test('enlaceWhatsApp sin dirección de la web no deja el hueco', () => {
  expect(mensajeDe(enlaceWhatsApp('987654321', 'K7P2QX', 'Gym Fuerza', ''))).toBe(
    'Hola, te invito a Gym Fuerza. Abre Gym App, toca "Tengo un código" y escribe: K7P2QX',
  );
});

test('el QR de entrada se escribe y se lee', () => {
  expect(textoQrEntrada('abc123')).toBe('gymapp:entrada:abc123');
  expect(leerQrEntrada('gymapp:entrada:abc123')).toBe('abc123');
  expect(leerQrEntrada('https://otra.cosa')).toBeNull();
  expect(leerQrEntrada('gymapp:entrada:')).toBeNull();
});
