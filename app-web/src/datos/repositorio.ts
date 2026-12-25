// Todo lo que las pantallas pueden pedir o guardar. Hay dos versiones:
// memoria.ts (modo demo) y la de Supabase (servidor real).

import type {
  Cliente,
  Ejercicio,
  FechaISO,
  Gimnasio,
  Invitacion,
  Pago,
  RegistroProgreso,
  ResultadoEntrada,
  Rutina,
  Sesion,
} from '../dominio/tipos';
import type { ArchivoVideo } from './video';

export interface Repositorio {
  // Sesión
  iniciarSesion(celular: string, contrasena: string): Promise<Sesion>;
  canjearInvitacion(
    codigo: string,
    celular: string,
    contrasena: string,
    nombre: string,
  ): Promise<Sesion>;
  cerrarSesion(): Promise<void>;
  sesionActual(): Promise<Sesion | null>;

  // Cliente y dueño
  miGimnasio(): Promise<Gimnasio>;

  // Dueño
  clientesDelGym(): Promise<Cliente[]>;
  registrarPago(clienteId: string): Promise<Pago>;
  // "Deshacer": solo vale para el último pago sin anular de ese cliente.
  anularPago(pagoId: string): Promise<void>;
  // Los pagos entre dos fechas (incluidas), anulados también. El más nuevo primero.
  pagos(desde: FechaISO, hasta: FechaISO): Promise<Pago[]>;
  invitarCliente(nombre: string, celular: string): Promise<Invitacion>;
  // El cliente se fue: deja de salir en la lista y ya no puede marcar entrada.
  darDeBaja(clienteId: string): Promise<void>;

  // Cliente
  miCliente(): Promise<Cliente>;
  registrarEntrada(textoQr: string): Promise<ResultadoEntrada>;
  asistenciasDelMes(): Promise<number>;
  catalogo(): Promise<{ rutinas: Rutina[]; ejercicios: Record<string, Ejercicio> }>;
  elegirRutina(rutinaId: string): Promise<void>;
  guardarProgreso(ejercicioId: string, pesoKg: number, reps: number): Promise<RegistroProgreso>;
  // Lo último anotado viene primero.
  miProgreso(): Promise<RegistroProgreso[]>;

  // Super admin
  // Todos los ejercicios del catálogo, ordenados por nombre.
  ejerciciosTodos(): Promise<Ejercicio[]>;
  // ejercicioId → dirección del video. null = los videos comunes.
  videos(gimnasioId: string | null): Promise<Record<string, string>>;
  // Sube el video (para todos o para un gym) y devuelve su dirección.
  subirVideo(
    ejercicioId: string,
    archivo: ArchivoVideo,
    gimnasioId: string | null,
  ): Promise<string>;
  gimnasios(): Promise<Gimnasio[]>;
  crearGimnasio(d: {
    nombre: string;
    mensualidad: number;
    cuotaSaas: number;
    celularDueno: string;
  }): Promise<{ gimnasio: Gimnasio; invitacion: Invitacion }>;
  actualizarGimnasio(
    id: string,
    cambios: Partial<Pick<Gimnasio, 'pagadoMes' | 'activo' | 'equipo' | 'hojaUrl'>>,
  ): Promise<Gimnasio>;
}
