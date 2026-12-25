// Repositorio sobre Supabase (el servidor real). Hace lo mismo que memoria.ts:
// pide y guarda los datos, pasa snake_case a camelCase y traduce los errores.

import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { LARGO_MINIMO_CONTRASENA, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { correoDeCelular, leerQrEntrada, normalizarCelular } from '../dominio/contacto';
import { hoyEnLima, mesDe } from '../dominio/fechas';
import { normalizarHojaUrl } from '../dominio/hoja';
import type {
  Cliente,
  Ejercicio,
  Equipo,
  FechaISO,
  Gimnasio,
  Invitacion,
  Pago,
  RegistroProgreso,
  ResultadoEntrada,
  Rol,
  Rutina,
  Sesion,
} from '../dominio/tipos';
import { ErrorApp, MENSAJE_HOJA_INVALIDA, type CodigoError } from './errores';
import type { Repositorio } from './repositorio';
import {
  type ArchivoVideo,
  MENSAJE_VIDEO_INVALIDO,
  revisarVideo,
  rutaDeVideo,
} from './video';

// La conexión con Supabase. La sesión queda guardada en el teléfono.
export function crearClienteSupabase(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      storage: AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

// ---------- Columnas que se piden ----------

// Con sesión, de "gimnasios" solo se pueden leer estas (nunca usar '*').
const COLUMNAS_GIMNASIO = 'id, nombre, mensualidad, activo, equipo';
const COLUMNAS_CLIENTE = 'id, gimnasio_id, nombre, celular, vence, rutina_id';
const COLUMNAS_PROGRESO = 'id, cliente_id, ejercicio_id, peso_kg, reps, fecha';

// ---------- Filas tal como llegan de Supabase ----------

type FilaPerfil = {
  rol: Rol | null;
  nombre: string;
  gimnasio_id: string | null;
  cliente_id: string | null;
};
type FilaGimnasio = {
  id: string;
  nombre: string;
  mensualidad: number;
  activo: boolean;
  equipo: Equipo[];
};
type FilaGimnasioCompleto = FilaGimnasio & {
  hoja_url: string | null;
  cuota_saas: number;
  pagado_mes: boolean; // lo calcula listar_gimnasios(): pagó este mes (hora de Lima)
  codigo_qr: string;
};
type FilaCliente = {
  id: string;
  gimnasio_id: string;
  nombre: string;
  celular: string;
  vence: FechaISO;
  rutina_id: string | null;
};
type FilaEjercicio = { id: string; nombre: string; pasos: string[]; video_url: string | null };
type FilaVideoGym = { ejercicio_id: string; url: string };
type FilaRutina = Omit<Rutina, 'dias'> & {
  dias: {
    nombre: string;
    dia_semana: number;
    ejercicios: { ejercicio_id: string; series: string }[];
  }[];
};
type FilaPago = {
  id: string;
  cliente_id: string;
  nombre_cliente: string;
  monto: number;
  fecha: FechaISO;
  vence_antes: FechaISO;
  vence_despues: FechaISO;
  anulado: boolean;
};
type FilaProgreso = {
  id: string;
  cliente_id: string;
  ejercicio_id: string;
  peso_kg: number;
  reps: number;
  fecha: FechaISO;
};
type FilaEntrada =
  | { ok: true; nombre: string; dias_restantes: number; nueva: boolean; asistencias_mes: number }
  | { ok: false; motivo: 'vencida' | 'otro_gym' | 'qr_invalido'; nombre?: string; vence?: string };

// ---------- De fila a los tipos de la app ----------

function aSesion(p: FilaPerfil & { rol: Rol }): Sesion {
  return { rol: p.rol, nombre: p.nombre, gimnasioId: p.gimnasio_id, clienteId: p.cliente_id };
}

function aGimnasio(f: FilaGimnasioCompleto): Gimnasio {
  return {
    id: f.id,
    nombre: f.nombre,
    mensualidad: Number(f.mensualidad),
    cuotaSaas: Number(f.cuota_saas),
    pagadoMes: f.pagado_mes,
    activo: f.activo,
    equipo: f.equipo,
    codigoQr: f.codigo_qr,
    hojaUrl: f.hoja_url,
  };
}

function aCliente(f: FilaCliente): Cliente {
  return {
    id: f.id,
    gimnasioId: f.gimnasio_id,
    nombre: f.nombre,
    celular: f.celular,
    vence: f.vence,
    rutinaId: f.rutina_id,
  };
}

function aEjercicio(f: FilaEjercicio): Ejercicio {
  return { id: f.id, nombre: f.nombre, pasos: f.pasos, videoUrl: f.video_url };
}

function aRutina(f: FilaRutina): Rutina {
  const dias = f.dias.map((dia) => ({
    nombre: dia.nombre,
    diaSemana: dia.dia_semana,
    ejercicios: dia.ejercicios.map((e) => ({ ejercicioId: e.ejercicio_id, series: e.series })),
  }));
  return { ...f, dias };
}

function aPago(f: FilaPago): Pago {
  return {
    id: f.id,
    clienteId: f.cliente_id,
    nombreCliente: f.nombre_cliente,
    monto: Number(f.monto),
    fecha: f.fecha,
    venceAntes: f.vence_antes,
    venceDespues: f.vence_despues,
    anulado: f.anulado,
  };
}

function aRegistro(f: FilaProgreso): RegistroProgreso {
  return {
    id: f.id,
    clienteId: f.cliente_id,
    ejercicioId: f.ejercicio_id,
    pesoKg: Number(f.peso_kg),
    reps: f.reps,
    fecha: f.fecha,
  };
}

function aResultado(f: FilaEntrada): ResultadoEntrada {
  if (!f.ok) return f;
  return {
    ok: true,
    nombre: f.nombre,
    diasRestantes: f.dias_restantes,
    nueva: f.nueva,
    asistenciasMes: f.asistencias_mes,
  };
}

// ---------- Errores ----------

type ErrorSupabase = { message: string; name?: string; code?: string };

// Si el mensaje del servidor contiene el texto de la izquierda, este es el error.
const ERRORES: [string, CodigoError, string][] = [
  ['suspendido', 'suspendido', 'El servicio está suspendido'],
  ['sin_permiso', 'sin_permiso', 'No tienes permiso para hacer esto'],
  ['codigo_invalido', 'codigo_invalido', 'El código no es válido para este celular'],
  ['celular_invalido', 'celular_invalido', 'Escribe un celular de 9 dígitos que empiece con 9'],
  ['celular_en_uso', 'celular_invalido', 'Ese celular ya tiene una cuenta'],
  [
    'pago_no_es_el_ultimo',
    'pago_no_es_el_ultimo',
    'Ese pago ya no es el último de este cliente. Revisa la lista.',
  ],
  ['Invalid login credentials', 'credenciales', 'Celular o contraseña incorrectos'],
  // Va antes que 'desconocido' porque lo contiene.
  ['ejercicio_desconocido', 'desconocido', 'Ese ejercicio no existe'],
  ['desconocido', 'desconocido', 'Esa rutina no existe'],
  ['video_invalido', 'video_invalido', MENSAJE_VIDEO_INVALIDO],
  // Así responde Storage si el archivo no cumple las reglas del bucket.
  ['maximum allowed size', 'video_invalido', MENSAJE_VIDEO_INVALIDO],
  ['mime type', 'video_invalido', MENSAJE_VIDEO_INVALIDO],
  // La regla de la tabla gimnasios: la dirección no es de Google Sheets.
  ['hoja_url_de_google', 'hoja_invalida', MENSAJE_HOJA_INVALIDA],
  ['JWT', 'sin_permiso', 'Tu sesión venció. Vuelve a entrar'],
];

const FALLO_DE_RED = /failed to fetch|fetch failed|network request failed|networkerror|load failed/i;

function traducir(error: ErrorSupabase): ErrorApp {
  if (error.name === 'AuthRetryableFetchError' || FALLO_DE_RED.test(error.message)) {
    return new ErrorApp('red', 'No hay conexión. Revisa tu internet e inténtalo de nuevo');
  }
  const conocido = ERRORES.find(([texto]) => error.message.includes(texto));
  if (conocido) return new ErrorApp(conocido[1], conocido[2]);
  return new ErrorApp('desconocido', 'Algo salió mal. Inténtalo de nuevo');
}

// Espera la respuesta de Supabase: devuelve los datos o lanza un ErrorApp.
async function pedir<T>(
  consulta: PromiseLike<{ data: unknown; error: ErrorSupabase | null }>,
): Promise<T> {
  const { data, error } = await consulta;
  if (error) throw traducir(error);
  return data as T;
}

// ---------- Revisiones antes de llamar al servidor ----------

function sinPermiso(): ErrorApp {
  return new ErrorApp('sin_permiso', 'No tienes permiso para hacer esto');
}

function progresoInvalido(): ErrorApp {
  return new ErrorApp('desconocido', 'Revisa el peso y las repeticiones');
}

function celularValido(texto: string): string {
  const celular = normalizarCelular(texto);
  if (!celular) {
    throw new ErrorApp('celular_invalido', 'Escribe un celular de 9 dígitos que empiece con 9');
  }
  return celular;
}

function revisarContrasena(contrasena: string): void {
  if (contrasena.length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorApp(
      'credenciales',
      `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres`,
    );
  }
}

export class RepositorioSupabase implements Repositorio {
  constructor(
    private cliente: SupabaseClient,
    private hoy: () => FechaISO = hoyEnLima,
  ) {}

  // ---------- Sesión ----------

  async iniciarSesion(celular: string, contrasena: string): Promise<Sesion> {
    const email = correoDeCelular(celularValido(celular));
    await pedir(this.cliente.auth.signInWithPassword({ email, password: contrasena }));
    const sesion = await this.leerSesion();
    if (sesion) return sesion;
    // Pasa si creó su usuario pero el código falló: todavía no tiene perfil.
    await this.cerrarSinFallar();
    throw new ErrorApp('credenciales', 'Tu cuenta no está terminada. Entra con "Tengo un código"');
  }

  async canjearInvitacion(
    codigo: string,
    celular: string,
    contrasena: string,
    nombre: string,
  ): Promise<Sesion> {
    const email = correoDeCelular(celularValido(celular));
    revisarContrasena(contrasena);
    await this.crearUsuario(email, contrasena);
    try {
      const perfil = await pedir<FilaPerfil & { rol: Rol }>(
        this.cliente.rpc('canjear_invitacion', { p_codigo: codigo.trim(), p_nombre: nombre }),
      );
      return aSesion(perfil);
    } catch (error) {
      await this.cerrarSinFallar(); // no dejar una sesión a medias
      throw error;
    }
  }

  async cerrarSesion(): Promise<void> {
    // 'local' = solo este equipo; sus otros celulares siguen dentro.
    const { error } = await this.cliente.auth.signOut({ scope: 'local' });
    if (error) throw traducir(error);
  }

  async sesionActual(): Promise<Sesion | null> {
    const { data, error } = await this.cliente.auth.getSession();
    if (error) {
      const fallo = traducir(error);
      // Sin internet es un error; otra cosa es que la sesión ya no sirve.
      if (fallo.codigo === 'red') throw fallo;
      return null;
    }
    if (!data.session) return null;
    try {
      return await this.leerSesion();
    } catch (fallo) {
      if (fallo instanceof ErrorApp && fallo.codigo === 'sin_permiso') return null;
      throw fallo;
    }
  }

  // ---------- Cliente y dueño ----------

  // La cuota y "pagado este mes" son cosa de F y el gym no puede leerlas: van
  // en 0 y false. El QR y la hoja solo los recibe el dueño; para el cliente
  // van vacíos.
  async miGimnasio(): Promise<Gimnasio> {
    const { sesion, gimnasio } = await this.miGym('cliente', 'dueno');
    const [codigoQr, hojaUrl] =
      sesion.rol === 'dueno'
        ? await Promise.all([
            pedir<string>(this.cliente.rpc('codigo_qr_de_mi_gym')),
            pedir<string | null>(this.cliente.rpc('hoja_de_mi_gym')),
          ])
        : ['', null];
    return aGimnasio({
      ...gimnasio,
      cuota_saas: 0,
      pagado_mes: false,
      codigo_qr: codigoQr,
      hoja_url: hojaUrl,
    });
  }

  // ---------- Dueño ----------

  async clientesDelGym(): Promise<Cliente[]> {
    const { gimnasio } = await this.miGym('dueno');
    const filas = await pedir<FilaCliente[]>(
      this.cliente
        .from('clientes')
        .select(COLUMNAS_CLIENTE)
        .eq('gimnasio_id', gimnasio.id)
        .eq('activo', true) // los dados de baja no salen
        .order('nombre'),
    );
    return filas.map(aCliente);
  }

  async registrarPago(clienteId: string): Promise<Pago> {
    const fila = await pedir<FilaPago>(
      this.cliente.rpc('registrar_pago', { p_cliente: clienteId }),
    );
    return aPago(fila);
  }

  async anularPago(pagoId: string): Promise<void> {
    await pedir(this.cliente.rpc('anular_pago', { p_pago: pagoId }));
  }

  async pagos(desde: FechaISO, hasta: FechaISO): Promise<Pago[]> {
    const filas = await pedir<FilaPago[]>(
      this.cliente.rpc('pagos_entre', { p_desde: desde, p_hasta: hasta }),
    );
    return filas.map(aPago);
  }

  async invitarCliente(nombre: string, celular: string): Promise<Invitacion> {
    const numero = celularValido(celular);
    const { gimnasio } = await this.miGym('dueno');
    const limpio = nombre.trim();
    const codigo = await pedir<string>(
      this.cliente.rpc('invitar_cliente', { p_nombre: limpio, p_celular: numero }),
    );
    return { codigo, celular: numero, rol: 'cliente', gimnasioId: gimnasio.id, nombre: limpio };
  }

  async darDeBaja(clienteId: string): Promise<void> {
    await pedir(this.cliente.rpc('dar_de_baja', { p_cliente: clienteId }));
  }

  // ---------- Cliente ----------

  async miCliente(): Promise<Cliente> {
    const id = await this.miClienteId();
    const fila = await pedir<FilaCliente>(
      this.cliente.from('clientes').select(COLUMNAS_CLIENTE).eq('id', id).single(),
    );
    return aCliente(fila);
  }

  async registrarEntrada(textoQr: string): Promise<ResultadoEntrada> {
    const codigo = leerQrEntrada(textoQr);
    if (!codigo) return { ok: false, motivo: 'qr_invalido' };
    const fila = await pedir<FilaEntrada>(
      this.cliente.rpc('registrar_entrada', { p_codigo_qr: codigo }),
    );
    return aResultado(fila);
  }

  async asistenciasDelMes(): Promise<number> {
    const id = await this.miClienteId();
    const inicioDeMes = `${this.hoy().slice(0, 7)}-01`;
    const filas = await pedir<unknown[]>(
      this.cliente.from('asistencias').select('fecha').eq('cliente_id', id).gte('fecha', inicioDeMes),
    );
    return filas.length;
  }

  async catalogo(): Promise<{ rutinas: Rutina[]; ejercicios: Record<string, Ejercicio> }> {
    // El super admin no tiene gym; los demás necesitan el suyo activo.
    const sesion = await this.exigirSesion('cliente', 'dueno', 'superadmin');
    const gym = sesion.rol === 'superadmin' ? null : (await this.miGym(sesion.rol)).gimnasio;
    const rutinas = await pedir<FilaRutina[]>(
      this.cliente
        .from('rutinas')
        .select('id, nombre, objetivo, nivel, entrenador, equipo, dias')
        .order('nombre'),
    );
    const ejercicios = await pedir<FilaEjercicio[]>(
      this.cliente.from('ejercicios').select('id, nombre, pasos, video_url'),
    );
    const delGym = gym ? await this.videosDeGym(gym.id) : {};
    return {
      rutinas: rutinas.map(aRutina),
      ejercicios: Object.fromEntries(
        ejercicios.map((f) => [f.id, aEjercicio({ ...f, video_url: delGym[f.id] ?? f.video_url })]),
      ),
    };
  }

  async elegirRutina(rutinaId: string): Promise<void> {
    await pedir(this.cliente.rpc('elegir_rutina', { p_rutina: rutinaId }));
  }

  async guardarProgreso(
    ejercicioId: string,
    pesoKg: number,
    reps: number,
  ): Promise<RegistroProgreso> {
    const pesoBueno = Number.isFinite(pesoKg) && pesoKg >= 0;
    if (!pesoBueno || !Number.isInteger(reps) || reps < 1) throw progresoInvalido();
    const clienteId = await this.miClienteId();
    // La fecha no se manda: el servidor pone la de hoy en Perú.
    const { data, error } = await this.cliente
      .from('progreso')
      .insert({ cliente_id: clienteId, ejercicio_id: ejercicioId, peso_kg: pesoKg, reps })
      .select(COLUMNAS_PROGRESO)
      .single();
    // 23503 = el ejercicio no existe en el catálogo.
    if (error) throw error.code === '23503' ? progresoInvalido() : traducir(error);
    return aRegistro(data as FilaProgreso);
  }

  async miProgreso(): Promise<RegistroProgreso[]> {
    const id = await this.miClienteId();
    const filas = await pedir<FilaProgreso[]>(
      this.cliente
        .from('progreso')
        .select(COLUMNAS_PROGRESO)
        .eq('cliente_id', id)
        .order('fecha', { ascending: false })
        .order('creado_en', { ascending: false }),
    );
    return filas.map(aRegistro);
  }

  // ---------- Super admin ----------

  async ejerciciosTodos(): Promise<Ejercicio[]> {
    await this.exigirSesion('superadmin');
    const filas = await pedir<FilaEjercicio[]>(
      this.cliente.from('ejercicios').select('id, nombre, pasos, video_url').order('nombre'),
    );
    return filas.map(aEjercicio);
  }

  async videos(gimnasioId: string | null): Promise<Record<string, string>> {
    await this.exigirSesion('superadmin');
    if (gimnasioId !== null) return this.videosDeGym(gimnasioId);
    const filas = await pedir<FilaEjercicio[]>(
      this.cliente.from('ejercicios').select('id, video_url'),
    );
    return Object.fromEntries(filas.flatMap((f) => (f.video_url ? [[f.id, f.video_url]] : [])));
  }

  // Primero sube el archivo a Storage y después guarda su dirección.
  async subirVideo(
    ejercicioId: string,
    archivo: ArchivoVideo,
    gimnasioId: string | null,
  ): Promise<string> {
    revisarVideo(archivo);
    await this.exigirSesion('superadmin');
    const bucket = this.cliente.storage.from('videos');
    const ruta = rutaDeVideo(ejercicioId, archivo, gimnasioId);
    await pedir(bucket.upload(ruta, archivo, { contentType: archivo.type, upsert: false }));
    const url = bucket.getPublicUrl(ruta).data.publicUrl;
    await pedir(
      this.cliente.rpc('poner_video', {
        p_ejercicio: ejercicioId,
        p_gimnasio: gimnasioId,
        p_url: url,
      }),
    );
    return url;
  }

  // El servidor revisa que sea el super admin.
  async gimnasios(): Promise<Gimnasio[]> {
    const filas = await pedir<FilaGimnasioCompleto[]>(this.cliente.rpc('listar_gimnasios'));
    return filas.map(aGimnasio);
  }

  async crearGimnasio(d: {
    nombre: string;
    mensualidad: number;
    cuotaSaas: number;
    celularDueno: string;
  }): Promise<{ gimnasio: Gimnasio; invitacion: Invitacion }> {
    const celular = celularValido(d.celularDueno);
    const creado = await pedir<{ gimnasio_id: string; codigo: string }>(
      this.cliente.rpc('crear_gimnasio', {
        p_nombre: d.nombre,
        p_mensualidad: d.mensualidad,
        p_cuota: d.cuotaSaas,
        p_celular: celular,
      }),
    );
    // El gym ya quedó guardado. Si falla la relectura no se puede perder el
    // código (reintentar crearía otro gym): se arma con lo que se escribió.
    const gimnasio = await this.buscarGimnasio(creado.gimnasio_id).catch(
      (): Gimnasio => ({
        id: creado.gimnasio_id,
        nombre: d.nombre,
        mensualidad: d.mensualidad,
        cuotaSaas: d.cuotaSaas,
        pagadoMes: false,
        activo: true,
        equipo: [],
        codigoQr: '',
        hojaUrl: null,
      }),
    );
    const invitacion: Invitacion = {
      codigo: creado.codigo,
      celular,
      rol: 'dueno',
      gimnasioId: gimnasio.id,
    };
    return { gimnasio, invitacion };
  }

  async actualizarGimnasio(
    id: string,
    cambios: Partial<Pick<Gimnasio, 'pagadoMes' | 'activo' | 'equipo' | 'hojaUrl'>>,
  ): Promise<Gimnasio> {
    // Los valores sin definir no se envían. Sin ".select()": no se puede leer todo.
    // "Pagado" guarda el mes de hoy ('YYYY-MM'); quitarlo lo deja vacío (null).
    // La hoja vacía también queda en null.
    const { pagadoMes, activo, equipo } = cambios;
    const hojaUrl = cambios.hojaUrl === undefined ? undefined : normalizarHojaUrl(cambios.hojaUrl);
    if (hojaUrl === 'invalida') throw new ErrorApp('hoja_invalida', MENSAJE_HOJA_INVALIDA);
    const pagadoMesDe = pagadoMes === undefined ? undefined : pagadoMes ? mesDe(this.hoy()) : null;
    const columnas = JSON.parse(
      JSON.stringify({ pagado_mes_de: pagadoMesDe, activo, equipo, hoja_url: hojaUrl }),
    );
    await pedir(this.cliente.from('gimnasios').update(columnas).eq('id', id));
    return this.buscarGimnasio(id);
  }

  // ---------- Ayudas internas ----------

  // Cierra la sesión sin tapar el error que se le quiere mostrar a la persona.
  private async cerrarSinFallar(): Promise<void> {
    await this.cerrarSesion().catch(() => {});
  }

  // Quién entró, según su fila en "perfiles" (null si no tiene).
  private async leerSesion(): Promise<Sesion | null> {
    const perfil = await pedir<FilaPerfil | null>(this.cliente.rpc('mi_perfil'));
    return perfil?.rol ? aSesion({ ...perfil, rol: perfil.rol }) : null;
  }

  private async exigirSesion(...roles: Rol[]): Promise<Sesion> {
    const sesion = await this.leerSesion();
    if (!sesion || !roles.includes(sesion.rol)) throw sinPermiso();
    return sesion;
  }

  // Mi gym; falla si está suspendido. Sin esto, las reglas del servidor
  // devolverían listas vacías en vez de avisar.
  private async miGym(...roles: Rol[]): Promise<{ sesion: Sesion; gimnasio: FilaGimnasio }> {
    const sesion = await this.exigirSesion(...roles);
    const gimnasio = await pedir<FilaGimnasio>(
      this.cliente
        .from('gimnasios')
        .select(COLUMNAS_GIMNASIO)
        .eq('id', sesion.gimnasioId)
        .single(),
    );
    if (!gimnasio.activo) throw new ErrorApp('suspendido', 'El servicio está suspendido');
    return { sesion, gimnasio };
  }

  private async videosDeGym(gimnasioId: string): Promise<Record<string, string>> {
    const filas = await pedir<FilaVideoGym[]>(
      this.cliente.from('videos_gym').select('ejercicio_id, url').eq('gimnasio_id', gimnasioId),
    );
    return Object.fromEntries(filas.map((f) => [f.ejercicio_id, f.url]));
  }

  private async miClienteId(): Promise<string> {
    const { sesion } = await this.miGym('cliente');
    if (!sesion.clienteId) throw sinPermiso();
    return sesion.clienteId;
  }

  private async buscarGimnasio(id: string): Promise<Gimnasio> {
    const gimnasio = (await this.gimnasios()).find((g) => g.id === id);
    if (!gimnasio) throw sinPermiso();
    return gimnasio;
  }

  // Crea el usuario en Supabase. Si ya existía (un intento anterior con el
  // código mal escrito), entra con la contraseña para poder canjear.
  private async crearUsuario(email: string, contrasena: string): Promise<void> {
    const { data, error } = await this.cliente.auth.signUp({ email, password: contrasena });
    if (!error) {
      // Sin sesión = en Supabase está activado "Confirm email"; debe estar apagado.
      if (!data.session) {
        throw new ErrorApp('desconocido', 'No se pudo crear la cuenta. Avisa a tu gimnasio');
      }
      return;
    }
    if (!error.message.includes('already registered')) throw traducir(error);
    const entrada = await this.cliente.auth.signInWithPassword({ email, password: contrasena });
    if (!entrada.error) return;
    const otro = traducir(entrada.error);
    if (otro.codigo !== 'credenciales') throw otro;
    // Mismo código que si el servidor dice "celular_en_uso".
    throw new ErrorApp('celular_invalido', 'Ese celular ya tiene una cuenta');
  }
}
