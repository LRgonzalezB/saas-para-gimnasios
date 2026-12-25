// Datos de ejemplo del modo demo (los mismos de demo/datos.js).
// Cambia aquí nombres, precios, rutinas o ejercicios de la demo.

import { mesDe, sumarDias } from '../dominio/fechas';
import { nuevoVencimiento } from '../dominio/membresia';
import type {
  Cliente,
  Ejercicio,
  FechaISO,
  Gimnasio,
  Invitacion,
  Pago,
  RegistroProgreso,
  Rutina,
  Sesion,
} from '../dominio/tipos';

export type Cuenta = Sesion & { celular: string; contrasena: string };

// La invitación guarda además la ficha del cliente, que se crea al invitarlo.
export type InvitacionGuardada = Invitacion & { clienteId?: string };

// El gym se guarda con el mes que pagó ('YYYY-MM', o null si nunca pagó).
// "Pagado este mes" (pagadoMes) se calcula al leerlo, comparando con hoy.
export type GimnasioGuardado = Omit<Gimnasio, 'pagadoMes'> & { pagadoMesDe: string | null };

// El cliente se guarda con "activo": false = dado de baja (no sale en Pagos).
export type ClienteGuardado = Cliente & { activo: boolean };

// El pago se guarda sin el nombre del cliente: se busca al leerlo.
export type PagoGuardado = Omit<Pago, 'nombreCliente'>;

export type DatosDemo = {
  gimnasios: GimnasioGuardado[];
  clientes: ClienteGuardado[];
  ejercicios: Record<string, Ejercicio>;
  rutinas: Rutina[];
  asistencias: { clienteId: string; fecha: FechaISO }[];
  progreso: RegistroProgreso[];
  cuentas: Cuenta[];
  invitaciones: InvitacionGuardada[];
  pagos: PagoGuardado[]; // en el orden en que se anotaron
  // Videos propios de un gym; los comunes van en ejercicios[id].videoUrl.
  videosGym: { gimnasioId: string; ejercicioId: string; url: string }[];
};

export const CONTRASENA_DEMO = 'demo1234';

// [nombre, días que le quedan desde hoy]. Negativo = ya venció.
// El primero es el cliente con el que se entra en la demo.
const CLIENTES: [string, number][] = [
  ['Lucía Ramos', 12],
  ['Carlos Huamán', -4],
  ['Diego Paredes', 2],
  ['María Quispe', 25],
  ['José Torres', -11],
  ['Ana Flores', 5],
  ['Renzo Castillo', 18],
  ['Valeria Mendoza', 0],
  ['Luis Chávez', -1],
  ['Camila Rojas', 29],
  ['Jorge Vargas', 7],
  ['Sofía Gutiérrez', 14],
];

// El primero ya pagó este mes; los otros dos no.
const crearGimnasios = (hoy: FechaISO): GimnasioGuardado[] => [
  {
    id: 'g1',
    nombre: 'Gym Fuerza Barrio',
    mensualidad: 70,
    cuotaSaas: 180,
    pagadoMesDe: mesDe(hoy),
    activo: true,
    equipo: ['barra', 'mancuernas', 'maquinas'],
    codigoQr: 'fuerza24',
    hojaUrl: null,
  },
  {
    id: 'g2',
    nombre: 'Box Norte',
    mensualidad: 70,
    cuotaSaas: 150,
    pagadoMesDe: null,
    activo: true,
    equipo: ['barra', 'pesas rusas'],
    codigoQr: 'boxnorte',
    hojaUrl: null,
  },
  {
    id: 'g3',
    nombre: 'Calistenia Parque',
    mensualidad: 70,
    cuotaSaas: 120,
    pagadoMesDe: null,
    activo: false,
    equipo: [],
    codigoQr: 'parque',
    hojaUrl: null,
  },
];

const EJERCICIOS: Record<string, Ejercicio> = {
  sentadilla: {
    id: 'sentadilla',
    nombre: 'Sentadilla con barra',
    pasos: [
      'Barra apoyada en la parte alta de la espalda.',
      'Pies al ancho de hombros, puntas un poco hacia afuera.',
      'Baja como si te sentaras, rodillas en la dirección de los pies.',
      'Sube empujando el suelo, espalda recta.',
    ],
    videoUrl: null,
  },
  prensa: {
    id: 'prensa',
    nombre: 'Prensa de piernas',
    pasos: [
      'Espalda pegada al respaldo.',
      'Baja hasta que las rodillas formen 90°.',
      'Empuja sin bloquear las rodillas arriba.',
    ],
    videoUrl: null,
  },
  zancadas: {
    id: 'zancadas',
    nombre: 'Zancadas con mancuernas',
    pasos: [
      'Un paso largo hacia adelante.',
      'Baja la rodilla de atrás casi hasta el suelo.',
      'Vuelve empujando con la pierna de adelante.',
    ],
    videoUrl: null,
  },
  flexiones: {
    id: 'flexiones',
    nombre: 'Flexiones de pecho',
    pasos: [
      'Manos un poco más abiertas que los hombros.',
      'Cuerpo recto de cabeza a talones.',
      'Baja el pecho casi al suelo y sube.',
    ],
    videoUrl: null,
  },
  fondos: {
    id: 'fondos',
    nombre: 'Fondos en banco',
    pasos: [
      'Manos en el borde del banco, piernas estiradas.',
      'Baja doblando los codos hacia atrás.',
      'Sube estirando los brazos.',
    ],
    videoUrl: null,
  },
  dominadas: {
    id: 'dominadas',
    nombre: 'Dominadas asistidas',
    pasos: [
      'Agarra la barra con las palmas hacia adelante.',
      'Sube llevando el pecho a la barra.',
      'Baja despacio, controlando.',
    ],
    videoUrl: null,
  },
  remo: {
    id: 'remo',
    nombre: 'Remo con mancuerna',
    pasos: [
      'Rodilla y mano apoyadas en el banco.',
      'Tira de la mancuerna hacia la cadera.',
      'Baja despacio sin girar el tronco.',
    ],
    videoUrl: null,
  },
  press: {
    id: 'press',
    nombre: 'Press de banca',
    pasos: [
      'Ojos debajo de la barra, pies firmes en el suelo.',
      'Baja la barra al centro del pecho.',
      'Empuja hacia arriba sin rebotar.',
    ],
    videoUrl: null,
  },
  swing: {
    id: 'swing',
    nombre: 'Swing con pesa rusa',
    pasos: [
      'Pesa entre las piernas, cadera hacia atrás.',
      'Empuja la cadera adelante con fuerza.',
      'La pesa sube hasta el pecho por la inercia, no por los brazos.',
    ],
    videoUrl: null,
  },
  gobletKb: {
    id: 'gobletKb',
    nombre: 'Sentadilla goblet con pesa rusa',
    pasos: [
      'Pesa rusa pegada al pecho.',
      'Baja manteniendo el pecho arriba.',
      'Sube empujando con los talones.',
    ],
    videoUrl: null,
  },
  burpees: {
    id: 'burpees',
    nombre: 'Burpees',
    pasos: [
      'Baja a cuclillas y apoya las manos.',
      'Salta con los pies atrás a posición de plancha.',
      'Vuelve y salta hacia arriba.',
    ],
    videoUrl: null,
  },
};

const RUTINAS: Rutina[] = [
  {
    id: 'hip-ini',
    nombre: 'Hipertrofia para empezar',
    objetivo: 'Hipertrofia',
    nivel: 'Principiante',
    entrenador: 'Entrenador de hipertrofia',
    equipo: ['barra', 'mancuernas', 'maquinas'],
    dias: [
      {
        nombre: 'Lunes · Piernas',
        diaSemana: 0,
        ejercicios: [
          { ejercicioId: 'sentadilla', series: '4 × 10' },
          { ejercicioId: 'prensa', series: '3 × 12' },
          { ejercicioId: 'zancadas', series: '3 × 10 por pierna' },
        ],
      },
      {
        nombre: 'Miércoles · Empuje',
        diaSemana: 2,
        ejercicios: [
          { ejercicioId: 'press', series: '4 × 10' },
          { ejercicioId: 'fondos', series: '3 × 12' },
          { ejercicioId: 'flexiones', series: '3 × al fallo' },
        ],
      },
      {
        nombre: 'Viernes · Tirón',
        diaSemana: 4,
        ejercicios: [
          { ejercicioId: 'dominadas', series: '4 × 8' },
          { ejercicioId: 'remo', series: '3 × 12 por brazo' },
        ],
      },
    ],
  },
  {
    id: 'cal-ini',
    nombre: 'Calistenia desde cero',
    objetivo: 'Fuerza con tu peso',
    nivel: 'Principiante',
    entrenador: 'Entrenador de calistenia',
    equipo: [],
    dias: [
      {
        nombre: 'Lunes · Cuerpo completo',
        diaSemana: 0,
        ejercicios: [
          { ejercicioId: 'flexiones', series: '4 × 8' },
          { ejercicioId: 'zancadas', series: '3 × 10' },
          { ejercicioId: 'fondos', series: '3 × 10' },
        ],
      },
      {
        nombre: 'Jueves · Cuerpo completo',
        diaSemana: 3,
        ejercicios: [
          { ejercicioId: 'dominadas', series: '4 × 5' },
          { ejercicioId: 'burpees', series: '3 × 10' },
        ],
      },
    ],
  },
  {
    id: 'kb-quema',
    nombre: 'Pesa rusa para bajar de peso',
    objetivo: 'Bajar de peso',
    nivel: 'Intermedio',
    entrenador: 'Por confirmar',
    equipo: ['pesas rusas'],
    dias: [
      {
        nombre: 'Martes · Circuito',
        diaSemana: 1,
        ejercicios: [
          { ejercicioId: 'swing', series: '5 × 15' },
          { ejercicioId: 'gobletKb', series: '4 × 12' },
          { ejercicioId: 'burpees', series: '4 × 10' },
        ],
      },
      {
        nombre: 'Sábado · Circuito',
        diaSemana: 5,
        ejercicios: [
          { ejercicioId: 'swing', series: '6 × 12' },
          { ejercicioId: 'gobletKb', series: '4 × 15' },
        ],
      },
    ],
  },
  {
    id: 'hip-int',
    nombre: 'Hipertrofia intermedia',
    objetivo: 'Hipertrofia',
    nivel: 'Intermedio',
    entrenador: 'Entrenador de hipertrofia',
    equipo: ['barra', 'mancuernas'],
    dias: [
      {
        nombre: 'Lunes · Piernas',
        diaSemana: 0,
        ejercicios: [
          { ejercicioId: 'sentadilla', series: '5 × 6' },
          { ejercicioId: 'zancadas', series: '4 × 10' },
        ],
      },
      {
        nombre: 'Jueves · Torso',
        diaSemana: 3,
        ejercicios: [
          { ejercicioId: 'press', series: '5 × 6' },
          { ejercicioId: 'remo', series: '4 × 10' },
          { ejercicioId: 'dominadas', series: '4 × 6' },
        ],
      },
    ],
  },
];

// El celular del primer cliente es el de la cuenta demo; los demás son inventados.
function crearClientes(hoy: FechaISO): ClienteGuardado[] {
  return CLIENTES.map(([nombre, venceEnDias], i) => ({
    id: `c${i + 1}`,
    gimnasioId: 'g1',
    nombre,
    celular: i === 0 ? '900000001' : String(910000000 + i),
    vence: sumarDias(hoy, venceEnDias),
    rutinaId: i === 0 ? 'hip-ini' : null,
    activo: true,
  }));
}

function crearAsistencias(hoy: FechaISO): DatosDemo['asistencias'] {
  return [1, 3, 5, 8].map((haceDias) => ({ clienteId: 'c1', fecha: sumarDias(hoy, -haceDias) }));
}

function crearProgreso(hoy: FechaISO): RegistroProgreso[] {
  // [ejercicio, peso en kg, repeticiones, hace cuántos días]
  const registros: [string, number, number, number][] = [
    ['sentadilla', 40, 10, 21],
    ['sentadilla', 45, 10, 14],
    ['sentadilla', 50, 8, 7],
    ['press', 30, 10, 9],
  ];
  return registros.map(([ejercicioId, pesoKg, reps, haceDias], i) => ({
    id: `p${i + 1}`,
    clienteId: 'c1',
    ejercicioId,
    pesoKg,
    reps,
    fecha: sumarDias(hoy, -haceDias),
  }));
}

// Ocho pagos: tres del mes anterior, cuatro de este mes y uno anulado. En este
// mes, el vencimiento de cada cliente es el que dejó su pago.
function crearPagos(hoy: FechaISO, clientes: ClienteGuardado[]): PagoGuardado[] {
  const inicioDeMes = `${mesDe(hoy)}-01`;
  const mesAnterior = mesDe(sumarDias(inicioDeMes, -1));
  const venceDe = (id: string) => clientes.find((c) => c.id === id)?.vence ?? hoy;
  const pago = (clienteId: string, fecha: FechaISO, venceAntes: FechaISO, anulado = false) => ({
    clienteId,
    monto: 70,
    fecha,
    venceAntes,
    venceDespues: nuevoVencimiento(venceAntes, fecha),
    anulado,
  });

  const anteriores = [
    ['c1', '05'],
    ['c4', '12'],
    ['c7', '20'],
  ].map(([id, dia]) => pago(id, `${mesAnterior}-${dia}`, `${mesAnterior}-${dia}`));

  // Del más antiguo al más nuevo. Si el mes recién empieza, quedan el día 1 y
  // el vencimiento del cliente se corre hasta donde llega ese pago.
  const deEsteMes = ['c1', 'c7', 'c4', 'c10'].map((id) => {
    const hace30 = sumarDias(venceDe(id), -30);
    const nuevo = pago(id, hace30 < inicioDeMes ? inicioDeMes : hace30, hace30);
    const cliente = clientes.find((c) => c.id === id);
    if (cliente) cliente.vence = nuevo.venceDespues;
    return nuevo;
  });

  // Uno anotado por error a c2 y deshecho: sigue vencido.
  const anulado = pago('c2', hoy, venceDe('c2'), true);

  return [...anteriores, ...deEsteMes, anulado].map((p, i) => ({ id: `pago${i + 1}`, ...p }));
}

function crearCuentas(): Cuenta[] {
  const contrasena = CONTRASENA_DEMO;
  return [
    {
      celular: '900000001',
      contrasena,
      rol: 'cliente',
      nombre: CLIENTES[0][0],
      gimnasioId: 'g1',
      clienteId: 'c1',
    },
    {
      celular: '900000002',
      contrasena,
      rol: 'dueno',
      nombre: 'Dueño del gym',
      gimnasioId: 'g1',
      clienteId: null,
    },
    {
      celular: '900000003',
      contrasena,
      rol: 'superadmin',
      nombre: 'F',
      gimnasioId: null,
      clienteId: null,
    },
  ];
}

// Devuelve una copia nueva cada vez, así la demo siempre empieza igual.
export function crearDatosDemo(hoy: FechaISO): DatosDemo {
  const clientes = crearClientes(hoy);
  return structuredClone({
    gimnasios: crearGimnasios(hoy),
    clientes,
    ejercicios: EJERCICIOS,
    rutinas: RUTINAS,
    asistencias: crearAsistencias(hoy),
    progreso: crearProgreso(hoy),
    cuentas: crearCuentas(),
    invitaciones: [],
    pagos: crearPagos(hoy, clientes),
    videosGym: [],
  });
}
