// Colores, letras y medidas de toda la app. Cambia aquí el aspecto.

export const colores = {
  marca: '#1F3FD6', // botones y logo
  ok: '#12793C', // pago al día
  mal: '#C8201A', // pago vencido y errores
  aviso: '#FFC21A', // vence pronto (encima, siempre texto "tinta")
  fondo: '#FFFFFF',
  panel: '#EEF1F6', // fondo de las tarjetas
  tinta: '#10131C', // texto principal
  suave: '#525B70', // texto secundario
  linea: '#D3D9E5',
};

export const espacio = {
  chico: 8,
  medio: 16,
  grande: 24,
};

export const radio = {
  boton: 10,
  tarjeta: 16,
};

export const altoBoton = 56;

// En pantallas grandes el contenido va centrado y no pasa de este ancho.
export const anchoMaximo = 560;

// Nombres de las letras (se cargan en app/_layout.tsx). Cada grosor es una
// letra distinta, por eso no hace falta "fontWeight".
export const letras = {
  normal: 'Barlow_400Regular',
  media: 'Barlow_500Medium',
  fuerte: 'Barlow_600SemiBold',
  titulo: 'BarlowCondensed_700Bold', // títulos
  numero: 'BarlowCondensed_800ExtraBold', // números grandes
};

// Tamaños de texto (nunca menos de 14).
export const tamano = {
  chico: 14,
  normal: 17,
  titulo: 40,
  portada: 56,
};
