// Pruebas de rutinas disponibles, día que toca y mejores pesos.
import {
  diaDeHoy,
  diasDeLaSemana,
  equipoQueFalta,
  mejoresPesos,
  objetivosDe,
  proximoDia,
  rutinasDisponibles,
} from '../rutinas';
import type { Equipo, RegistroProgreso, Rutina } from '../tipos';

function rutina(id: string, equipo: Equipo[], objetivo = 'Hipertrofia'): Rutina {
  // Lunes, miércoles y viernes.
  const dias = ['Día A', 'Día B', 'Día C'].map((nombre, i) => ({
    nombre,
    diaSemana: i * 2,
    ejercicios: [],
  }));
  return { id, nombre: id, objetivo, nivel: 'Principiante', entrenador: 'Ana', equipo, dias };
}

function registro(ejercicioId: string, pesoKg: number): RegistroProgreso {
  return { id: 'r', clienteId: 'c', ejercicioId, pesoKg, reps: 8, fecha: '2026-12-21' };
}

const rutinas = [
  rutina('sin-equipo', []),
  rutina('barra', ['barra'], 'Bajar de peso'),
  rutina('rusas', ['pesas rusas']),
  rutina('barra-rusas', ['barra', 'pesas rusas']),
];
const equipoGym: Equipo[] = ['barra', 'mancuernas'];
const ids = (lista: Rutina[]) => lista.map((r) => r.id);

test('solo quedan las rutinas cuyo equipo tiene el gym', () => {
  expect(ids(rutinasDisponibles(rutinas, equipoGym, 'Todas'))).toEqual(['sin-equipo', 'barra']);
});

test('se puede filtrar por objetivo', () => {
  expect(ids(rutinasDisponibles(rutinas, equipoGym, 'Hipertrofia'))).toEqual(['sin-equipo']);
});

test('objetivosDe no repite y respeta el orden', () => {
  const lista = ['Hipertrofia', 'Bajar de peso', 'Hipertrofia'].map((o) => rutina(o, [], o));
  expect(objetivosDe(lista)).toEqual(['Hipertrofia', 'Bajar de peso']);
});

test('diaDeHoy da el día de la rutina que cae hoy, o null si toca descansar', () => {
  const r = rutina('r', []);
  expect(diaDeHoy(r, '2026-12-21')?.nombre).toBe('Día A'); // lunes
  expect(diaDeHoy(r, '2026-12-22')).toBeNull(); // martes
  expect(diaDeHoy(r, '2026-12-23')?.nombre).toBe('Día B'); // miércoles
  expect(diaDeHoy(r, '2026-12-20')).toBeNull(); // domingo
});

test('proximoDia busca después de hoy y da la vuelta a la semana', () => {
  const r = rutina('r', []);
  expect(proximoDia(r, '2026-12-22')?.nombre).toBe('Día B'); // martes
  expect(proximoDia(r, '2026-12-20')?.nombre).toBe('Día A'); // domingo
  expect(proximoDia(r, '2026-12-26')?.nombre).toBe('Día A'); // sábado
  expect(proximoDia({ ...r, dias: [] }, '2026-12-21')).toBeNull();
});

test('mejoresPesos guarda el mayor de cada ejercicio', () => {
  const registros = [
    registro('sentadilla', 40),
    registro('sentadilla', 50),
    registro('sentadilla', 45),
    registro('press', 30),
  ];
  expect(mejoresPesos(registros)).toEqual({ sentadilla: 50, press: 30 });
  expect(mejoresPesos([])).toEqual({});
});

test('diasDeLaSemana marca los días reales de la rutina', () => {
  const semana = diasDeLaSemana(rutina('r', []));
  expect(semana.map((d) => d.letra).join('')).toBe('LMXJVSD');
  expect(semana.map((d) => d.toca)).toEqual([true, false, true, false, true, false, false]);
});

test('equipoQueFalta no repite lo que piden varias rutinas', () => {
  expect(equipoQueFalta(rutinas, equipoGym)).toEqual(['pesas rusas']);
});
