// Pruebas de las fechas de calendario (texto YYYY-MM-DD).
import {
  diaYMes,
  fechaCorta,
  diasEntre,
  fechaLarga,
  hoyEnLima,
  hoyISO,
  mesDe,
  mismoMes,
  nombreMes,
  sumarDias,
} from '../fechas';

test('hoyISO usa la fecha local, incluso cerca de la medianoche', () => {
  expect(hoyISO(new Date(2026, 11, 21, 23, 59))).toBe('2026-12-21');
  expect(hoyISO(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
});

test('hoyEnLima da la fecha de Lima, sea cual sea la zona del aparato', () => {
  expect(hoyEnLima(new Date('2026-12-23T03:00:00Z'))).toBe('2026-12-22');
  expect(hoyEnLima(new Date('2026-12-23T06:00:00Z'))).toBe('2026-12-23');
});

test('sumarDias cruza fin de mes y de año', () => {
  expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  expect(sumarDias('2027-03-01', -1)).toBe('2027-02-28');
  expect(sumarDias('2026-12-21', 30)).toBe('2027-01-20');
});

test('diasEntre cuenta días, con signo', () => {
  expect(diasEntre('2026-12-21', '2027-01-20')).toBe(30);
  expect(diasEntre('2026-12-21', '2026-12-17')).toBe(-4);
});

test('mesDe da el año y el mes', () => {
  expect(mesDe('2026-12-21')).toBe('2026-12');
});

test('mismoMes compara año y mes', () => {
  expect(mismoMes('2026-12-01', '2026-12-31')).toBe(true);
  expect(mismoMes('2026-12-31', '2027-01-01')).toBe(false);
});

test('diaYMes y nombreMes escriben en español', () => {
  expect(diaYMes('2026-12-07')).toBe('7 de diciembre');
  expect(nombreMes('2026-12')).toBe('diciembre');
});

test('fechaCorta escribe el día y el mes abreviado', () => {
  expect(fechaCorta('2026-12-07')).toBe('7 dic');
  expect(fechaCorta('2027-01-31')).toBe('31 ene');
});

test('fechaLarga escribe la fecha en español', () => {
  const texto = fechaLarga('2026-12-29');
  expect(texto).toContain('29');
  expect(texto).toContain('diciembre');
});

// La hora de Lima va 5 horas detrás de UTC: así se nota si alguien usa toISOString().
test('las pruebas corren con la hora de Lima', () => {
  expect(new Date(2026, 11, 21).getTimezoneOffset()).toBe(300);
});
