// La dirección de la hoja de Google Sheets de cada gym.
// idDeHoja es una copia del de supabase/functions/hoja-pagos/fila.ts (la app
// no puede importar archivos de fuera de app-web). Si cambias uno, cambia el
// otro: supabase-tests/hoja.test.ts revisa que digan lo mismo.

// El id de la hoja, de 'https://docs.google.com/spreadsheets/d/<id>/edit...'.
// Otra cosa → null.
export function idDeHoja(url: string): string | null {
  const encontrado = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(
    url.trim(),
  );
  return encontrado ? encontrado[1] : null;
}

// Lo que escribió el super admin, listo para guardar:
// vacío → null (quita la hoja); dirección de Google → sin espacios; otra cosa → 'invalida'.
export function normalizarHojaUrl(texto: string | null): string | null | 'invalida' {
  const limpio = (texto ?? '').trim();
  if (limpio === '') return null;
  return idDeHoja(limpio) ? limpio : 'invalida';
}
