// Las formas de los datos que usa toda la app (gimnasio, cliente, rutina...).

export type FechaISO = string; // 'YYYY-MM-DD'
export type Rol = 'cliente' | 'dueno' | 'superadmin';
export type Equipo = 'barra' | 'mancuernas' | 'maquinas' | 'pesas rusas';

export interface Gimnasio {
  id: string;
  nombre: string;
  mensualidad: number;
  cuotaSaas: number;
  pagadoMes: boolean;
  activo: boolean;
  equipo: Equipo[];
  codigoQr: string;
  hojaUrl: string | null; // la hoja de Google con los pagos, si ya tiene
}

export interface Cliente {
  id: string;
  gimnasioId: string;
  nombre: string;
  celular: string;
  vence: FechaISO;
  rutinaId: string | null;
}

// Un pago que anotó el dueño. "Deshacer" no lo borra: lo marca como anulado.
export interface Pago {
  id: string;
  clienteId: string;
  nombreCliente: string;
  monto: number;
  fecha: FechaISO;
  venceAntes: FechaISO;
  venceDespues: FechaISO;
  anulado: boolean;
}

export interface Ejercicio {
  id: string;
  nombre: string;
  pasos: string[];
  videoUrl: string | null;
}

export interface DiaRutina {
  nombre: string;
  diaSemana: number; // 0 = lunes … 6 = domingo
  ejercicios: { ejercicioId: string; series: string }[];
}

export interface Rutina {
  id: string;
  nombre: string;
  objetivo: string;
  nivel: 'Principiante' | 'Intermedio' | 'Avanzado';
  entrenador: string;
  equipo: Equipo[];
  dias: DiaRutina[];
}

export interface RegistroProgreso {
  id: string;
  clienteId: string;
  ejercicioId: string;
  pesoKg: number;
  reps: number;
  fecha: FechaISO;
}

export interface Invitacion {
  codigo: string;
  celular: string;
  rol: 'cliente' | 'dueno';
  gimnasioId: string;
  nombre?: string; // el nombre que escribió el dueño al invitar a un cliente
}

export interface Sesion {
  rol: Rol;
  nombre: string;
  gimnasioId: string | null;
  clienteId: string | null;
}

export type ResultadoEntrada =
  | { ok: true; nombre: string; diasRestantes: number; nueva: boolean; asistenciasMes: number }
  | {
      ok: false;
      motivo: 'vencida' | 'otro_gym' | 'qr_invalido' | 'suspendido';
      nombre?: string;
      vence?: FechaISO;
    };

export type TipoSituacion = 'ok' | 'aviso' | 'mal';
