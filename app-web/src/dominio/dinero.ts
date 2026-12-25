// Cómo se escribe el dinero en toda la app.

// "S/ 70", "S/ 6 580" o, si hay céntimos, "S/ 70.50".
export function soles(n: number): string {
  const [entero, centimos] = (Number.isInteger(n) ? String(n) : n.toFixed(2)).split('.');
  const conEspacios = entero.replace(/\B(?=(\d{3})+$)/g, ' ');
  return `S/ ${conEspacios}${centimos ? `.${centimos}` : ''}`;
}
