// Repositorio en memoria: el modo demo y las pruebas. Aplica las mismas
// reglas que el servidor, pero todo se pierde al recargar la página.

import { LARGO_MINIMO_CONTRASENA } from '../config';
import { generarCodigo, generarCodigoQr, leerQrEntrada, normalizarCelular } from '../dominio/contacto';
import { hoyEnLima, mesDe, mismoMes } from '../dominio/fechas';
import { normalizarHojaUrl } from '../dominio/hoja';
import { diasRestantes, nuevoVencimiento } from '../dominio/membresia';
import type {
  Cliente,
  Ejercicio,
  FechaISO,
  Gimnasio,
  Invitacion,
  Pago,
  RegistroProgreso,
  ResultadoEntrada,
  Rol,
  Sesion,
} from '../dominio/tipos';
import {
  type ClienteGuardado,
  crearDatosDemo,
  type Cuenta,
  type DatosDemo,
  type GimnasioGuardado,
  type InvitacionGuardada,
  type PagoGuardado,
} from './datosDemo';
import { ErrorApp, MENSAJE_HOJA_INVALIDA } from './errores';
import type { Repositorio } from './repositorio';
import { type ArchivoVideo, revisarVideo, rutaDeVideo } from './video';

// Las cuentas guardan la contraseña; la sesión que se entrega no.
function aSesion({ rol, nombre, gimnasioId, clienteId }: Cuenta): Sesion {
  return { rol, nombre, gimnasioId, clienteId };
}

function sinPermiso(): ErrorApp {
  return new ErrorApp('sin_permiso', 'No tienes permiso para hacer esto');
}

function celularValido(texto: string): string {
  const celular = normalizarCelular(texto);
  if (!celular) {
    throw new ErrorApp('celular_invalido', 'Escribe un celular de 9 dígitos que empiece con 9');
  }
  return celular;
}

// El cliente como lo ve la app (sin "activo", que solo usa este archivo).
function aCliente({ activo: _activo, ...cliente }: ClienteGuardado): Cliente {
  return structuredClone(cliente);
}

function progresoInvalido(): ErrorApp {
  return new ErrorApp('desconocido', 'Revisa el peso y las repeticiones');
}

export class RepositorioMemoria implements Repositorio {
  private datos: DatosDemo;
  private hoy: () => FechaISO;
  private sesion: Sesion | null = null;

  constructor(opciones: { datos?: DatosDemo; hoy?: () => FechaISO } = {}) {
    this.hoy = opciones.hoy ?? hoyEnLima;
    this.datos = structuredClone(opciones.datos ?? crearDatosDemo(this.hoy()));
  }

  // ---------- Sesión ----------

  // Solo para la demo: entra sin contraseña. "clienteId" permite ver la app
  // como otro cliente (por ejemplo 'c2', que tiene la mensualidad vencida).
  async entrarComo(rol: Rol, clienteId = 'c1'): Promise<Sesion> {
    if (rol === 'cliente') {
      const { nombre, gimnasioId } = this.buscarCliente(clienteId);
      return this.abrirSesion({ rol, nombre, gimnasioId, clienteId });
    }
    const cuenta = this.datos.cuentas.find((c) => c.rol === rol);
    if (!cuenta) throw sinPermiso();
    return this.abrirSesion(aSesion(cuenta));
  }

  async iniciarSesion(celular: string, contrasena: string): Promise<Sesion> {
    const numero = celularValido(celular);
    const cuenta = this.datos.cuentas.find(
      (c) => c.celular === numero && c.contrasena === contrasena,
    );
    if (!cuenta) throw new ErrorApp('credenciales', 'Celular o contraseña incorrectos');
    return this.abrirSesion(aSesion(cuenta));
  }

  async canjearInvitacion(
    codigo: string,
    celular: string,
    contrasena: string,
    nombre: string,
  ): Promise<Sesion> {
    const numero = celularValido(celular);
    const invitacion = this.buscarInvitacion(codigo, numero);
    this.revisarCuentaNueva(numero, contrasena);

    const { rol, gimnasioId } = invitacion;
    // Si el cliente no escribe su nombre, se usa el que puso el dueño.
    const nombreFinal = nombre.trim() || invitacion.nombre || '';
    // Normalmente la ficha ya existe (se creó al invitar); si no, se crea ahora.
    const clienteId =
      rol === 'cliente'
        ? (invitacion.clienteId ?? this.crearCliente(gimnasioId, nombreFinal, numero).id)
        : null;
    const cuenta = { celular: numero, contrasena, rol, nombre: nombreFinal, gimnasioId, clienteId };
    this.datos.cuentas.push(cuenta);
    // Se borra para que el código no se pueda usar otra vez.
    this.datos.invitaciones = this.datos.invitaciones.filter((i) => i !== invitacion);
    return this.abrirSesion(aSesion(cuenta));
  }

  async cerrarSesion(): Promise<void> {
    this.sesion = null;
  }

  async sesionActual(): Promise<Sesion | null> {
    return structuredClone(this.sesion);
  }

  // ---------- Cliente y dueño ----------

  // La hoja de Google solo la recibe el dueño (en Supabase, hoja_de_mi_gym()).
  async miGimnasio(): Promise<Gimnasio> {
    const gimnasio = this.aGimnasio(this.gimnasioDeSesion('cliente', 'dueno'));
    return this.sesion?.rol === 'dueno' ? gimnasio : { ...gimnasio, hojaUrl: null };
  }

  // ---------- Dueño ----------

  async clientesDelGym(): Promise<Cliente[]> {
    const gym = this.gimnasioDeSesion('dueno');
    // Los dados de baja no salen.
    const mios = this.datos.clientes.filter((c) => c.gimnasioId === gym.id && c.activo);
    return mios.map(aCliente);
  }

  async registrarPago(clienteId: string): Promise<Pago> {
    const cliente = this.clienteDeMiGym(clienteId);
    const venceAntes = cliente.vence;
    cliente.vence = nuevoVencimiento(venceAntes, this.hoy());
    const pago: PagoGuardado = {
      id: `pago${this.datos.pagos.length + 1}`,
      clienteId,
      monto: this.buscarGimnasio(cliente.gimnasioId).mensualidad,
      fecha: this.hoy(),
      venceAntes,
      venceDespues: cliente.vence,
      anulado: false,
    };
    this.datos.pagos.push(pago);
    return this.aPago(pago);
  }

  async anularPago(pagoId: string): Promise<void> {
    const pago = this.datos.pagos.find((p) => p.id === pagoId);
    // Un pago de otro gym (o que no existe) da 'sin_permiso'.
    const cliente = this.clienteDeMiGym(pago?.clienteId ?? '');
    // La lista está en el orden en que se anotaron: el último es el más nuevo.
    const ultimo = this.datos.pagos.filter((p) => p.clienteId === cliente.id && !p.anulado).at(-1);
    if (!ultimo || ultimo.id !== pagoId) {
      throw new ErrorApp(
        'pago_no_es_el_ultimo',
        'Ese pago ya no es el último de este cliente. Revisa la lista.',
      );
    }
    cliente.vence = ultimo.venceAntes;
    ultimo.anulado = true;
  }

  async pagos(desde: FechaISO, hasta: FechaISO): Promise<Pago[]> {
    const gym = this.gimnasioDeSesion('dueno');
    const mios = this.datos.pagos.filter(
      (p) =>
        this.buscarCliente(p.clienteId).gimnasioId === gym.id &&
        p.fecha >= desde &&
        p.fecha <= hasta,
    );
    // El más nuevo primero: por fecha y, el mismo día, el último anotado.
    mios.reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));
    return mios.map((p) => this.aPago(p));
  }

  // Crea YA la ficha del cliente (vence hoy), para que salga en Pagos antes
  // de que cree su cuenta. Si ese celular ya tenía ficha en el gym, se usa esa.
  async invitarCliente(nombre: string, celular: string): Promise<Invitacion> {
    const gym = this.gimnasioDeSesion('dueno');
    const numero = this.celularLibre(celular);
    // El nombre se guarda sin espacios al inicio ni al final (igual que el servidor).
    const limpio = nombre.trim();
    const ficha =
      this.datos.clientes.find((c) => c.gimnasioId === gym.id && c.celular === numero) ??
      this.crearCliente(gym.id, limpio, numero);
    ficha.activo = true; // si estaba dado de baja, vuelve
    return this.crearInvitacion(numero, 'cliente', gym.id, limpio, ficha.id);
  }

  async darDeBaja(clienteId: string): Promise<void> {
    this.clienteDeMiGym(clienteId).activo = false;
  }

  // ---------- Cliente ----------

  async miCliente(): Promise<Cliente> {
    return aCliente(this.clienteDeSesion());
  }

  async registrarEntrada(textoQr: string): Promise<ResultadoEntrada> {
    const cliente = this.clienteDeSesion();
    const codigo = leerQrEntrada(textoQr);
    if (!codigo) return { ok: false, motivo: 'qr_invalido' };
    // Dado de baja por el dueño: ya no entra (igual que el servidor).
    if (!cliente.activo) throw sinPermiso();
    if (codigo !== this.gimnasioDeSesion('cliente').codigoQr) {
      return { ok: false, motivo: 'otro_gym' };
    }

    const { nombre, vence } = cliente;
    const quedan = diasRestantes(vence, this.hoy());
    if (quedan < 0) return { ok: false, motivo: 'vencida', nombre, vence };

    const nueva = this.anotarAsistencia(cliente.id);
    const asistenciasMes = this.contarAsistenciasDelMes(cliente.id);
    return { ok: true, nombre, diasRestantes: quedan, nueva, asistenciasMes };
  }

  async asistenciasDelMes(): Promise<number> {
    return this.contarAsistenciasDelMes(this.clienteDeSesion().id);
  }

  // El catálogo es igual para todos (salvo los videos propios del gym), pero
  // hay que haber entrado y, si no eres super admin, tu gym tiene que estar activo.
  async catalogo() {
    const { rol } = this.exigirRol('cliente', 'dueno', 'superadmin');
    const gym = rol === 'superadmin' ? null : this.gimnasioDeSesion(rol);
    const { rutinas, ejercicios } = structuredClone(this.datos);
    for (const v of this.datos.videosGym) {
      if (v.gimnasioId === gym?.id) ejercicios[v.ejercicioId].videoUrl = v.url;
    }
    return { rutinas, ejercicios };
  }

  async elegirRutina(rutinaId: string): Promise<void> {
    const cliente = this.clienteDeSesion();
    if (!this.datos.rutinas.some((r) => r.id === rutinaId)) {
      throw new ErrorApp('desconocido', 'Esa rutina no existe');
    }
    cliente.rutinaId = rutinaId;
  }

  async guardarProgreso(
    ejercicioId: string,
    pesoKg: number,
    reps: number,
  ): Promise<RegistroProgreso> {
    const clienteId = this.clienteDeSesion().id;
    this.revisarProgreso(ejercicioId, pesoKg, reps);
    const registro = {
      id: `p${this.datos.progreso.length + 1}`,
      clienteId,
      ejercicioId,
      pesoKg,
      reps,
      fecha: this.hoy(),
    };
    this.datos.progreso.push(registro);
    return structuredClone(registro);
  }

  async miProgreso(): Promise<RegistroProgreso[]> {
    const { id } = this.clienteDeSesion();
    // Lo último anotado primero, igual que el servidor.
    return structuredClone(this.datos.progreso.filter((r) => r.clienteId === id).reverse());
  }

  // ---------- Super admin ----------

  async ejerciciosTodos(): Promise<Ejercicio[]> {
    this.exigirRol('superadmin');
    const todos = Object.values(this.datos.ejercicios);
    return structuredClone(todos.sort((a, b) => a.nombre.localeCompare(b.nombre)));
  }

  async videos(gimnasioId: string | null): Promise<Record<string, string>> {
    this.exigirRol('superadmin');
    const pares =
      gimnasioId === null
        ? Object.values(this.datos.ejercicios).flatMap((e) =>
            e.videoUrl ? [[e.id, e.videoUrl]] : [],
          )
        : this.datos.videosGym
            .filter((v) => v.gimnasioId === gimnasioId)
            .map((v) => [v.ejercicioId, v.url]);
    return Object.fromEntries(pares);
  }

  // No guarda el archivo: solo una dirección de mentira para la demo.
  async subirVideo(
    ejercicioId: string,
    archivo: ArchivoVideo,
    gimnasioId: string | null,
  ): Promise<string> {
    revisarVideo(archivo);
    this.exigirRol('superadmin');
    if (!Object.hasOwn(this.datos.ejercicios, ejercicioId)) {
      throw new ErrorApp('desconocido', 'Ese ejercicio no existe');
    }
    if (gimnasioId !== null) this.buscarGimnasio(gimnasioId);
    const url = `memoria://videos/${rutaDeVideo(ejercicioId, archivo, gimnasioId)}`;
    if (gimnasioId === null) {
      this.datos.ejercicios[ejercicioId].videoUrl = url;
    } else {
      const otros = this.datos.videosGym.filter(
        (v) => v.gimnasioId !== gimnasioId || v.ejercicioId !== ejercicioId,
      );
      this.datos.videosGym = [...otros, { gimnasioId, ejercicioId, url }];
    }
    return url;
  }

  async gimnasios(): Promise<Gimnasio[]> {
    this.exigirRol('superadmin');
    return this.datos.gimnasios.map((g) => this.aGimnasio(g));
  }

  async crearGimnasio(d: {
    nombre: string;
    mensualidad: number;
    cuotaSaas: number;
    celularDueno: string;
  }): Promise<{ gimnasio: Gimnasio; invitacion: Invitacion }> {
    this.exigirRol('superadmin');
    // Se revisa antes de crear nada para no dejar un gym sin dueño.
    const celular = this.celularLibre(d.celularDueno);
    const id = `g${this.datos.gimnasios.length + 1}`;
    const gimnasio: GimnasioGuardado = {
      id,
      nombre: d.nombre,
      mensualidad: d.mensualidad,
      cuotaSaas: d.cuotaSaas,
      pagadoMesDe: null,
      activo: true,
      equipo: [],
      codigoQr: generarCodigoQr(),
      hojaUrl: null,
    };
    this.datos.gimnasios.push(gimnasio);
    const invitacion = this.crearInvitacion(celular, 'dueno', id);
    return { gimnasio: this.aGimnasio(gimnasio), invitacion };
  }

  async actualizarGimnasio(
    id: string,
    cambios: Partial<Pick<Gimnasio, 'pagadoMes' | 'activo' | 'equipo' | 'hojaUrl'>>,
  ): Promise<Gimnasio> {
    // Lo escrito se revisa primero (igual que en Supabase, antes de llamar al servidor).
    const hojaUrl = cambios.hojaUrl === undefined ? undefined : normalizarHojaUrl(cambios.hojaUrl);
    if (hojaUrl === 'invalida') throw new ErrorApp('hoja_invalida', MENSAJE_HOJA_INVALIDA);
    this.exigirRol('superadmin');
    const gimnasio = this.buscarGimnasio(id);
    const { pagadoMes, activo, equipo } = cambios;
    // "Pagado" guarda el mes de hoy; quitarlo lo deja vacío (igual que el servidor).
    if (pagadoMes !== undefined) gimnasio.pagadoMesDe = pagadoMes ? mesDe(this.hoy()) : null;
    if (activo !== undefined) gimnasio.activo = activo;
    if (equipo !== undefined) gimnasio.equipo = [...equipo];
    if (hojaUrl !== undefined) gimnasio.hojaUrl = hojaUrl;
    return this.aGimnasio(gimnasio);
  }

  // ---------- Ayudas internas ----------

  // El gym como lo ve la app: "pagadoMes" es true solo si pagó este mes.
  private aGimnasio({ pagadoMesDe, ...resto }: GimnasioGuardado): Gimnasio {
    return structuredClone({ ...resto, pagadoMes: pagadoMesDe === mesDe(this.hoy()) });
  }

  private aPago(pago: PagoGuardado): Pago {
    return { ...pago, nombreCliente: this.buscarCliente(pago.clienteId).nombre };
  }

  private abrirSesion(sesion: Sesion): Sesion {
    this.sesion = sesion;
    return structuredClone(sesion);
  }

  private exigirRol(...roles: Rol[]): Sesion {
    if (!this.sesion || !roles.includes(this.sesion.rol)) throw sinPermiso();
    return this.sesion;
  }

  // El gym de la persona que entró; falla si está suspendido.
  private gimnasioDeSesion(...roles: Rol[]): GimnasioGuardado {
    const { gimnasioId } = this.exigirRol(...roles);
    const gimnasio = this.buscarGimnasio(gimnasioId);
    if (!gimnasio.activo) throw new ErrorApp('suspendido', 'El servicio está suspendido');
    return gimnasio;
  }

  private clienteDeSesion(): ClienteGuardado {
    this.gimnasioDeSesion('cliente');
    return this.buscarCliente(this.sesion?.clienteId);
  }

  private clienteDeMiGym(clienteId: string): ClienteGuardado {
    const gym = this.gimnasioDeSesion('dueno');
    const cliente = this.buscarCliente(clienteId);
    if (cliente.gimnasioId !== gym.id) throw sinPermiso();
    return cliente;
  }

  private buscarGimnasio(id: string | null): GimnasioGuardado {
    const gimnasio = this.datos.gimnasios.find((g) => g.id === id);
    if (!gimnasio) throw sinPermiso();
    return gimnasio;
  }

  private buscarCliente(id: string | null | undefined): ClienteGuardado {
    const cliente = this.datos.clientes.find((c) => c.id === id);
    if (!cliente) throw sinPermiso();
    return cliente;
  }

  private buscarInvitacion(codigo: string, celular: string): InvitacionGuardada {
    const buscado = codigo.trim().toUpperCase();
    const invitacion = this.datos.invitaciones.find(
      (i) => i.codigo === buscado && i.celular === celular,
    );
    if (!invitacion) {
      throw new ErrorApp('codigo_invalido', 'El código no es válido para este celular');
    }
    return invitacion;
  }

  private revisarCuentaNueva(celular: string, contrasena: string): void {
    if (this.datos.cuentas.some((c) => c.celular === celular)) {
      throw new ErrorApp('celular_invalido', 'Ese celular ya tiene una cuenta');
    }
    if (contrasena.length < LARGO_MINIMO_CONTRASENA) {
      throw new ErrorApp(
        'credenciales',
        `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres`,
      );
    }
  }

  // Un celular válido que todavía no tiene cuenta (para invitarlo).
  private celularLibre(texto: string): string {
    const celular = celularValido(texto);
    if (this.datos.cuentas.some((c) => c.celular === celular)) {
      throw new ErrorApp('celular_invalido', 'Ese celular ya tiene una cuenta');
    }
    return celular;
  }

  // Peso de 0 o más, repeticiones enteras de 1 o más y un ejercicio que exista.
  private revisarProgreso(ejercicioId: string, pesoKg: number, reps: number): void {
    const pesoBueno = Number.isFinite(pesoKg) && pesoKg >= 0;
    const repsBuenas = Number.isInteger(reps) && reps >= 1;
    const existe = Object.hasOwn(this.datos.ejercicios, ejercicioId);
    if (!pesoBueno || !repsBuenas || !existe) throw progresoInvalido();
  }

  private crearInvitacion(
    celular: string,
    rol: Invitacion['rol'],
    gimnasioId: string,
    nombre?: string,
    clienteId?: string,
  ): Invitacion {
    const invitacion: Invitacion = { codigo: generarCodigo(), celular, rol, gimnasioId };
    if (nombre !== undefined) invitacion.nombre = nombre;
    // La ficha del cliente se guarda, pero no se entrega a la pantalla.
    this.datos.invitaciones.push(clienteId ? { ...invitacion, clienteId } : invitacion);
    return structuredClone(invitacion);
  }

  // Un cliente nuevo empieza con "vence hoy": su primer pago le da 30 días.
  private crearCliente(gimnasioId: string, nombre: string, celular: string): ClienteGuardado {
    const id = `c${this.datos.clientes.length + 1}`;
    const vence = this.hoy();
    const cliente = { id, gimnasioId, nombre, celular, vence, rutinaId: null, activo: true };
    this.datos.clientes.push(cliente);
    return cliente;
  }

  // Devuelve false si hoy ya había marcado su entrada.
  private anotarAsistencia(clienteId: string): boolean {
    const fecha = this.hoy();
    const yaVino = this.datos.asistencias.some(
      (a) => a.clienteId === clienteId && a.fecha === fecha,
    );
    if (!yaVino) this.datos.asistencias.push({ clienteId, fecha });
    return !yaVino;
  }

  private contarAsistenciasDelMes(clienteId: string): number {
    const hoy = this.hoy();
    return this.datos.asistencias.filter((a) => a.clienteId === clienteId && mismoMes(a.fecha, hoy))
      .length;
  }
}
