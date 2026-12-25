// Pruebas del repositorio sobre Supabase con un cliente falso (sin internet):
// qué le pide a Supabase, cómo convierte las filas y cómo traduce los errores.

import type { SupabaseClient } from '@supabase/supabase-js';

import { ErrorApp, type CodigoError } from '../errores';
import { RepositorioSupabase } from '../supabase';

type Respuesta = { data?: any; error?: any };
type Llamada = [string, ...any[]];

const DUENO = { id: 'u1', rol: 'dueno', nombre: 'Rosa', gimnasio_id: 'g', cliente_id: null };
const CLIENTE = { id: 'u2', rol: 'cliente', nombre: 'Ana', gimnasio_id: 'g', cliente_id: 'c' };
const ADMIN = { id: 'u3', rol: 'superadmin', nombre: 'F', gimnasio_id: null, cliente_id: null };
const GYM = {
  id: 'g',
  nombre: 'Gym Uno',
  mensualidad: 70,
  activo: true,
  equipo: ['barra'],
};
const GYM_COMPLETO = {
  ...GYM,
  hoja_url: null,
  cuota_saas: 180,
  pagado_mes: true,
  codigo_qr: 'abc',
};
const COLUMNAS_GYM = 'id, nombre, mensualidad, activo, equipo';
const FILA_CLIENTE = {
  id: 'c',
  gimnasio_id: 'g',
  nombre: 'Ana',
  celular: '987654321',
  vence: '2026-12-26',
  rutina_id: null,
};

// Cliente falso: responde lo que se le programe y anota cada llamada.
// "rpc" y "tablas" se buscan por nombre; "auth" por nombre de la función.
function falso(
  r: {
    rpc?: Record<string, Respuesta>;
    tablas?: Record<string, Respuesta>;
    auth?: Record<string, Respuesta>;
    subida?: Respuesta;
  } = {},
) {
  const llamadas: Llamada[] = [];
  const responder = (x?: Respuesta) => ({ data: x?.data ?? null, error: x?.error ?? null });

  const auth = Object.fromEntries(
    ['signInWithPassword', 'signUp', 'signOut', 'getSession'].map((nombre) => [
      nombre,
      async (...args: any[]) => {
        llamadas.push([nombre, ...args]);
        const porDefecto = { data: { session: { user: {} } } };
        return responder(r.auth?.[nombre] ?? porDefecto);
      },
    ]),
  );

  const cliente = {
    auth,
    storage: {
      from: (bucket: string) => ({
        upload: async (...args: any[]) => {
          llamadas.push(['upload', bucket, ...args]);
          return responder(r.subida);
        },
        getPublicUrl: (ruta: string) => ({ data: { publicUrl: `https://x/${bucket}/${ruta}` } }),
      }),
    },
    rpc: async (nombre: string, args?: any) => {
      llamadas.push(['rpc', nombre, args]);
      return responder(r.rpc?.[nombre]);
    },
    from: (tabla: string) => {
      llamadas.push(['from', tabla]);
      const consulta: any = {
        then: (si: any, no: any) => Promise.resolve(responder(r.tablas?.[tabla])).then(si, no),
      };
      for (const metodo of ['select', 'insert', 'update', 'eq', 'gte', 'order', 'single']) {
        consulta[metodo] = (...args: any[]) => {
          llamadas.push([`${tabla}.${metodo}`, ...args]);
          return consulta;
        };
      }
      return consulta;
    },
  };

  const repo = new RepositorioSupabase(cliente as unknown as SupabaseClient, () => '2026-12-21');
  const nombres = () => llamadas.map((l) => (l[0] === 'rpc' ? `rpc:${l[1]}` : l[0]));
  const de = (nombre: string) => llamadas.filter((l) => l[0] === nombre).map((l) => l.slice(1));
  return { repo, llamadas, nombres, de };
}

async function esperarError(promesa: Promise<unknown>, codigo: CodigoError, mensaje?: string) {
  await expect(promesa).rejects.toBeInstanceOf(ErrorApp);
  await expect(promesa).rejects.toMatchObject(mensaje ? { codigo, message: mensaje } : { codigo });
}

const falla = (message: string, extra = {}) => ({ error: { message, ...extra } });
const perfil = (p: object) => ({ mi_perfil: { data: p } });

describe('sesión', () => {
  test('iniciar sesión usa el correo sintético y convierte el perfil', async () => {
    const { repo, llamadas } = falso({ rpc: perfil(DUENO) });
    expect(await repo.iniciarSesion('+51 987 654 321', 'x')).toEqual({
      rol: 'dueno',
      nombre: 'Rosa',
      gimnasioId: 'g',
      clienteId: null,
    });
    expect(llamadas).toEqual([
      ['signInWithPassword', { email: '987654321@usuarios.gymapp.local', password: 'x' }],
      ['rpc', 'mi_perfil', undefined],
    ]);
  });

  test('contraseña mala y celular inválido (sin llamar a Supabase)', async () => {
    const mala = falso({ auth: { signInWithPassword: falla('Invalid login credentials') } });
    await esperarError(mala.repo.iniciarSesion('987654321', 'x'), 'credenciales');

    const { repo, llamadas } = falso();
    await esperarError(repo.iniciarSesion('123', 'x'), 'celular_invalido');
    await esperarError(repo.canjearInvitacion('AAAAAA', '123', 'secreta', 'A'), 'celular_invalido');
    await esperarError(repo.invitarCliente('A', '123'), 'celular_invalido');
    await esperarError(
      repo.crearGimnasio({ nombre: 'G', mensualidad: 1, cuotaSaas: 1, celularDueno: '1' }),
      'celular_invalido',
    );
    expect(llamadas).toEqual([]);
  });

  test('una cuenta sin perfil se cierra y explica qué hacer', async () => {
    const vacio = { id: null, rol: null, nombre: null, gimnasio_id: null, cliente_id: null };
    const { repo, nombres } = falso({ rpc: perfil(vacio) });
    await esperarError(repo.iniciarSesion('987654321', 'secreta'), 'credenciales');
    expect(nombres()).toContain('signOut');
  });

  test('si falla el cierre, igual avisa que la cuenta no está terminada', async () => {
    const { repo } = falso({
      rpc: perfil({ rol: null }),
      auth: { signOut: falla('Failed to fetch') },
    });
    await esperarError(
      repo.iniciarSesion('987654321', 'secreta'),
      'credenciales',
      'Tu cuenta no está terminada. Entra con "Tengo un código"',
    );
  });

  test('sesión actual: null si el servidor rechaza la sesión', async () => {
    const vencida = falso({
      auth: {
        getSession: {
          data: { session: null },
          ...falla('Invalid Refresh Token: Refresh Token Not Found', { name: 'AuthApiError' }),
        },
      },
    });
    expect(await vencida.repo.sesionActual()).toBeNull();

    const invalida = falso({ rpc: { mi_perfil: falla('JWT expired', { code: 'PGRST303' }) } });
    expect(await invalida.repo.sesionActual()).toBeNull();
  });

  test('sesión actual: sin internet sigue siendo un error', async () => {
    const { repo } = falso({
      auth: { getSession: falla('{}', { name: 'AuthRetryableFetchError' }) },
    });
    await esperarError(repo.sesionActual(), 'red');
  });

  test('sesión actual: null sin sesión o sin perfil', async () => {
    const sin = falso({ auth: { getSession: { data: { session: null } } } });
    expect(await sin.repo.sesionActual()).toBeNull();
    expect(sin.nombres()).toEqual(['getSession']);

    expect(await falso({ rpc: perfil({ rol: null }) }).repo.sesionActual()).toBeNull();
    expect(await falso({ rpc: perfil(CLIENTE) }).repo.sesionActual()).toMatchObject({
      clienteId: 'c',
    });
  });

  test('cerrar sesión cierra solo en este equipo', async () => {
    const { repo, llamadas } = falso();
    await repo.cerrarSesion();
    expect(llamadas).toEqual([['signOut', { scope: 'local' }]]);
  });
});

describe('canjear invitación', () => {
  const canjear = (repo: RepositorioSupabase) =>
    repo.canjearInvitacion(' abc234 ', '987 654 321', 'secreta', 'Ana');
  const credenciales = { email: '987654321@usuarios.gymapp.local', password: 'secreta' };
  const YA_REGISTRADO = falla('User already registered');

  test('crea el usuario y canjea el código', async () => {
    const { repo, llamadas } = falso({ rpc: { canjear_invitacion: { data: CLIENTE } } });
    expect(await canjear(repo)).toMatchObject({ rol: 'cliente', clienteId: 'c' });
    expect(llamadas).toEqual([
      ['signUp', credenciales],
      ['rpc', 'canjear_invitacion', { p_codigo: 'abc234', p_nombre: 'Ana' }],
    ]);
  });

  test('contraseña corta: no llama a Supabase', async () => {
    const { repo, llamadas } = falso();
    await esperarError(
      repo.canjearInvitacion('AAAAAA', '987654321', '12345', 'Ana'),
      'credenciales',
      'La contraseña debe tener al menos 6 caracteres',
    );
    expect(llamadas).toEqual([]);
  });

  test('código malo: cierra la sesión recién creada', async () => {
    const { repo, nombres } = falso({ rpc: { canjear_invitacion: falla('codigo_invalido') } });
    await esperarError(canjear(repo), 'codigo_invalido');
    expect(nombres()).toEqual(['signUp', 'rpc:canjear_invitacion', 'signOut']);
  });

  test('reintento: el usuario ya existe sin perfil, entra y canjea', async () => {
    const { repo, nombres } = falso({
      auth: { signUp: YA_REGISTRADO },
      rpc: { canjear_invitacion: { data: CLIENTE } },
    });
    expect(await canjear(repo)).toMatchObject({ rol: 'cliente' });
    expect(nombres()).toEqual(['signUp', 'signInWithPassword', 'rpc:canjear_invitacion']);
  });

  test('el celular ya tiene cuenta', async () => {
    const conOtraClave = falso({
      auth: { signUp: YA_REGISTRADO, signInWithPassword: falla('Invalid login credentials') },
    });
    await esperarError(
      canjear(conOtraClave.repo),
      'celular_invalido',
      'Ese celular ya tiene una cuenta',
    );

    const conPerfil = falso({
      auth: { signUp: YA_REGISTRADO },
      rpc: { canjear_invitacion: falla('celular_en_uso') },
    });
    await esperarError(canjear(conPerfil.repo), 'celular_invalido', 'Ese celular ya tiene una cuenta');
  });

  test('si Supabase no abre la sesión al registrar, avisa', async () => {
    const { repo, nombres } = falso({ auth: { signUp: { data: { session: null } } } });
    await esperarError(canjear(repo), 'desconocido');
    expect(nombres()).toEqual(['signUp']);
  });
});

describe('errores', () => {
  test.each<[string, CodigoError]>([
    ['suspendido', 'suspendido'],
    ['sin_permiso', 'sin_permiso'],
    ['codigo_invalido', 'codigo_invalido'],
    ['celular_invalido', 'celular_invalido'],
    ['desconocido', 'desconocido'],
    ['TypeError: Failed to fetch', 'red'],
    ['TypeError: Network request failed', 'red'],
    ['algo raro', 'desconocido'],
  ])('el error "%s" del servidor es %s', async (mensaje, codigo) => {
    const { repo } = falso({ rpc: { elegir_rutina: falla(mensaje) } });
    await esperarError(repo.elegirRutina('r'), codigo);
  });

  test('sin internet al entrar (error de auth) es "red"', async () => {
    const { repo } = falso({
      auth: { signInWithPassword: falla('{}', { name: 'AuthRetryableFetchError' }) },
    });
    await esperarError(repo.iniciarSesion('987654321', 'x'), 'red');
  });
});

describe('gimnasio', () => {
  test('el cliente no pide ni recibe el QR ni la cuota', async () => {
    const { repo, de, nombres } = falso({
      rpc: perfil(CLIENTE),
      tablas: { gimnasios: { data: GYM } },
    });
    expect(await repo.miGimnasio()).toEqual({
      id: 'g',
      nombre: 'Gym Uno',
      mensualidad: 70,
      activo: true,
      equipo: ['barra'],
      cuotaSaas: 0,
      pagadoMes: false,
      codigoQr: '',
      hojaUrl: null,
    });
    expect(de('gimnasios.select')).toEqual([[COLUMNAS_GYM]]);
    expect(nombres()).not.toContain('rpc:codigo_qr_de_mi_gym');
    expect(nombres()).not.toContain('rpc:hoja_de_mi_gym');
  });

  test('el dueño recibe el QR por su función', async () => {
    const { repo } = falso({
      rpc: { ...perfil(DUENO), codigo_qr_de_mi_gym: { data: 'abc' } },
      tablas: { gimnasios: { data: GYM } },
    });
    expect(await repo.miGimnasio()).toMatchObject({ codigoQr: 'abc', cuotaSaas: 0 });
  });

  test('suspendido y super admin no pasan', async () => {
    const suspendido = falso({
      rpc: perfil(DUENO),
      tablas: { gimnasios: { data: { ...GYM, activo: false } } },
    });
    await esperarError(suspendido.repo.miGimnasio(), 'suspendido');
    await esperarError(suspendido.repo.clientesDelGym(), 'suspendido');
    await esperarError(falso({ rpc: perfil(ADMIN) }).repo.miGimnasio(), 'sin_permiso');
  });
});

describe('dueño', () => {
  const tablas = { gimnasios: { data: GYM }, clientes: { data: [FILA_CLIENTE] } };

  test('lista sus clientes en camelCase; un cliente no puede', async () => {
    const { repo } = falso({ rpc: perfil(DUENO), tablas });
    expect(await repo.clientesDelGym()).toEqual([
      {
        id: 'c',
        gimnasioId: 'g',
        nombre: 'Ana',
        celular: '987654321',
        vence: '2026-12-26',
        rutinaId: null,
      },
    ]);
    await esperarError(falso({ rpc: perfil(CLIENTE), tablas }).repo.clientesDelGym(), 'sin_permiso');
  });

  test('la lista pide solo los clientes activos (sin los dados de baja)', async () => {
    const { repo, de } = falso({ rpc: perfil(DUENO), tablas });
    await repo.clientesDelGym();
    expect(de('clientes.eq')).toEqual([
      ['gimnasio_id', 'g'],
      ['activo', true],
    ]);
  });

  test('dar de baja llama a su función', async () => {
    const { repo, de } = falso();
    await repo.darDeBaja('c');
    expect(de('rpc')).toEqual([['dar_de_baja', { p_cliente: 'c' }]]);
    const fallo = falso({ rpc: { dar_de_baja: falla('sin_permiso') } });
    await esperarError(fallo.repo.darDeBaja('c'), 'sin_permiso');
  });

  const FILA_PAGO = {
    id: 'p',
    cliente_id: 'c',
    nombre_cliente: 'Ana',
    monto: '70', // numeric puede llegar como texto
    fecha: '2026-12-21',
    vence_antes: '2026-12-17',
    vence_despues: '2027-01-20',
    anulado: false,
  };
  const PAGO = {
    id: 'p',
    clienteId: 'c',
    nombreCliente: 'Ana',
    monto: 70,
    fecha: '2026-12-21',
    venceAntes: '2026-12-17',
    venceDespues: '2027-01-20',
    anulado: false,
  };

  test('registrar y anular un pago', async () => {
    const { repo, de } = falso({ rpc: { registrar_pago: { data: FILA_PAGO } } });
    expect(await repo.registrarPago('c')).toEqual(PAGO);
    await repo.anularPago('p');
    expect(de('rpc')).toEqual([
      ['registrar_pago', { p_cliente: 'c' }],
      ['anular_pago', { p_pago: 'p' }],
    ]);
  });

  test('pide los pagos entre dos fechas', async () => {
    const { repo, de } = falso({ rpc: { pagos_entre: { data: [FILA_PAGO] } } });
    expect(await repo.pagos('2026-12-01', '2026-12-31')).toEqual([PAGO]);
    expect(de('rpc')).toEqual([['pagos_entre', { p_desde: '2026-12-01', p_hasta: '2026-12-31' }]]);
  });

  test('anular un pago que ya no es el último', async () => {
    const { repo } = falso({ rpc: { anular_pago: falla('pago_no_es_el_ultimo') } });
    await esperarError(repo.anularPago('p'), 'pago_no_es_el_ultimo');
    await expect(repo.anularPago('p')).rejects.toThrow(
      'Ese pago ya no es el último de este cliente. Revisa la lista.',
    );
  });

  test('invitar un cliente', async () => {
    const { repo, de } = falso({
      rpc: { ...perfil(DUENO), invitar_cliente: { data: 'ABC234' } },
      tablas,
    });
    expect(await repo.invitarCliente(' Ana ', '+51 987-654-321')).toEqual({
      codigo: 'ABC234',
      celular: '987654321',
      rol: 'cliente',
      gimnasioId: 'g',
      nombre: 'Ana',
    });
    expect(de('rpc')).toContainEqual([
      'invitar_cliente',
      { p_nombre: 'Ana', p_celular: '987654321' },
    ]);
  });
});

describe('cliente', () => {
  const base = { gimnasios: { data: GYM } };

  test('registrar entrada manda solo el código y convierte la respuesta', async () => {
    const data = { ok: true, nombre: 'Ana', dias_restantes: 5, nueva: true, asistencias_mes: 3 };
    const { repo, de } = falso({ rpc: { registrar_entrada: { data } } });
    expect(await repo.registrarEntrada('gymapp:entrada:abc')).toEqual({
      ok: true,
      nombre: 'Ana',
      diasRestantes: 5,
      nueva: true,
      asistenciasMes: 3,
    });
    expect(de('rpc')).toEqual([['registrar_entrada', { p_codigo_qr: 'abc' }]]);
  });

  test('entrada rechazada y texto que no es un QR', async () => {
    const data = { ok: false, motivo: 'vencida', nombre: 'Ana', vence: '2026-12-17' };
    expect(
      await falso({ rpc: { registrar_entrada: { data } } }).repo.registrarEntrada(
        'gymapp:entrada:abc',
      ),
    ).toEqual(data);

    const { repo, llamadas } = falso();
    expect(await repo.registrarEntrada('hola')).toEqual({ ok: false, motivo: 'qr_invalido' });
    expect(llamadas).toEqual([]);
  });

  test('mi ficha y asistencias del mes', async () => {
    const { repo, de } = falso({
      rpc: perfil(CLIENTE),
      tablas: {
        ...base,
        clientes: { data: FILA_CLIENTE },
        asistencias: { data: [{ fecha: '2026-12-02' }, { fecha: '2026-12-21' }] },
      },
    });
    expect(await repo.miCliente()).toMatchObject({ id: 'c', gimnasioId: 'g' });
    expect(await repo.asistenciasDelMes()).toBe(2);
    expect(de('asistencias.eq')).toEqual([['cliente_id', 'c']]);
    expect(de('asistencias.gte')).toEqual([['fecha', '2026-12-01']]);
  });

  test('catálogo en el formato de la app', async () => {
    const rutina = {
      id: 'r',
      nombre: 'Fuerza',
      objetivo: 'Ganar fuerza',
      nivel: 'Principiante',
      entrenador: 'Luis',
      equipo: ['barra'],
      dias: [{ nombre: 'Lunes', dia_semana: 0, ejercicios: [{ ejercicio_id: 'sentadilla', series: '4 × 10' }] }],
    };
    const ejercicio = { id: 'sentadilla', nombre: 'Sentadilla', pasos: ['Baja'], video_url: 'v' };
    const { repo } = falso({
      rpc: perfil(CLIENTE),
      tablas: { ...base, rutinas: { data: [rutina] }, ejercicios: { data: [ejercicio] }, videos_gym: { data: [] } },
    });
    expect(await repo.catalogo()).toEqual({
      rutinas: [
        {
          ...rutina,
          dias: [{ nombre: 'Lunes', diaSemana: 0, ejercicios: [{ ejercicioId: 'sentadilla', series: '4 × 10' }] }],
        },
      ],
      ejercicios: {
        sentadilla: { id: 'sentadilla', nombre: 'Sentadilla', pasos: ['Baja'], videoUrl: 'v' },
      },
    });
  });

  const FILA_PROGRESO = {
    id: 'p',
    cliente_id: 'c',
    ejercicio_id: 'sentadilla',
    peso_kg: 42.5,
    reps: 8,
    fecha: '2026-12-21',
  };
  const REGISTRO = {
    id: 'p',
    clienteId: 'c',
    ejercicioId: 'sentadilla',
    pesoKg: 42.5,
    reps: 8,
    fecha: '2026-12-21',
  };

  test('guardar y leer progreso', async () => {
    const guardar = falso({
      rpc: perfil(CLIENTE),
      tablas: { ...base, progreso: { data: FILA_PROGRESO } },
    });
    expect(await guardar.repo.guardarProgreso('sentadilla', 42.5, 8)).toEqual(REGISTRO);
    expect(guardar.de('progreso.insert')).toEqual([
      [{ cliente_id: 'c', ejercicio_id: 'sentadilla', peso_kg: 42.5, reps: 8 }],
    ]);

    const leer = falso({
      rpc: perfil(CLIENTE),
      tablas: { ...base, progreso: { data: [FILA_PROGRESO] } },
    });
    expect(await leer.repo.miProgreso()).toEqual([REGISTRO]);
    // Lo más nuevo primero; "creado_en" desempata los del mismo día.
    expect(leer.de('progreso.order')).toEqual([
      ['fecha', { ascending: false }],
      ['creado_en', { ascending: false }],
    ]);
  });

  test.each([
    [-1, 8],
    [NaN, 8],
    [Infinity, 8],
    [50, 0],
    [50, 1.5],
  ])('peso %s y %s repeticiones no se envían', async (peso, reps) => {
    const { repo, llamadas } = falso();
    await esperarError(
      repo.guardarProgreso('sentadilla', peso, reps),
      'desconocido',
      'Revisa el peso y las repeticiones',
    );
    expect(llamadas).toEqual([]);
  });

  test('un ejercicio que no existe', async () => {
    const { repo } = falso({
      rpc: perfil(CLIENTE),
      tablas: { ...base, progreso: falla('violates foreign key constraint', { code: '23503' }) },
    });
    await esperarError(
      repo.guardarProgreso('nada', 1, 1),
      'desconocido',
      'Revisa el peso y las repeticiones',
    );
  });
});

describe('super admin', () => {
  const COMPLETO = {
    id: 'g',
    nombre: 'Gym Uno',
    mensualidad: 70,
    cuotaSaas: 180,
    pagadoMes: true,
    activo: true,
    equipo: ['barra'],
    codigoQr: 'abc',
    hojaUrl: null,
  };
  const listar = { listar_gimnasios: { data: [GYM_COMPLETO] } };

  test('lista los gyms con todas las columnas', async () => {
    const { repo, nombres } = falso({ rpc: listar });
    expect(await repo.gimnasios()).toEqual([COMPLETO]);
    expect(nombres()).toEqual(['rpc:listar_gimnasios']);
  });

  test('crear un gym con su invitación', async () => {
    const { repo, de } = falso({
      rpc: { ...listar, crear_gimnasio: { data: { gimnasio_id: 'g', codigo: 'ABC234' } } },
    });
    const datos = { nombre: 'Gym Uno', mensualidad: 70, cuotaSaas: 180 };
    expect(await repo.crearGimnasio({ ...datos, celularDueno: '987 654 321' })).toEqual({
      gimnasio: COMPLETO,
      invitacion: { codigo: 'ABC234', celular: '987654321', rol: 'dueno', gimnasioId: 'g' },
    });
    expect(de('rpc')[0]).toEqual([
      'crear_gimnasio',
      { p_nombre: 'Gym Uno', p_mensualidad: 70, p_cuota: 180, p_celular: '987654321' },
    ]);
  });

  test('si no puede releer el gym recién creado, igual entrega el código', async () => {
    const { repo } = falso({
      rpc: {
        crear_gimnasio: { data: { gimnasio_id: 'g2', codigo: 'ABC234' } },
        listar_gimnasios: falla('Failed to fetch'),
      },
    });
    const datos = { nombre: 'Gym Dos', mensualidad: 70, cuotaSaas: 180 };
    expect(await repo.crearGimnasio({ ...datos, celularDueno: '987654321' })).toEqual({
      gimnasio: {
        ...datos,
        id: 'g2',
        codigoQr: '',
        hojaUrl: null,
        pagadoMes: false,
        activo: true,
        equipo: [],
      },
      invitacion: { codigo: 'ABC234', celular: '987654321', rol: 'dueno', gimnasioId: 'g2' },
    });
  });

  test('actualizar cambia solo lo pedido, sin "returning", y vuelve a leer', async () => {
    const { repo, llamadas } = falso({ rpc: listar });
    expect(await repo.actualizarGimnasio('g', { pagadoMes: true })).toEqual(COMPLETO);
    expect(llamadas).toEqual([
      ['from', 'gimnasios'],
      ['gimnasios.update', { pagado_mes_de: '2026-12' }],
      ['gimnasios.eq', 'id', 'g'],
      ['rpc', 'listar_gimnasios', undefined],
    ]);
    await esperarError(repo.actualizarGimnasio('otro', { activo: false }), 'sin_permiso');
  });

  test('"pagado" guarda el mes de hoy y quitarlo lo deja vacío', async () => {
    const { repo, de } = falso({ rpc: listar });
    await repo.actualizarGimnasio('g', { pagadoMes: false });
    await repo.actualizarGimnasio('g', { activo: true, equipo: [] });
    expect(de('gimnasios.update')).toEqual([
      [{ pagado_mes_de: null }],
      [{ activo: true, equipo: [] }],
    ]);
  });
});

describe('hoja de Google', () => {
  const HOJA = 'https://docs.google.com/spreadsheets/d/1AbC/edit';
  const listar = { listar_gimnasios: { data: [{ ...GYM_COMPLETO, hoja_url: HOJA }] } };

  test('el dueño recibe la dirección de su hoja por su función', async () => {
    const { repo, de } = falso({
      rpc: {
        ...perfil(DUENO),
        codigo_qr_de_mi_gym: { data: 'abc' },
        hoja_de_mi_gym: { data: HOJA },
      },
      tablas: { gimnasios: { data: GYM } },
    });
    expect(await repo.miGimnasio()).toMatchObject({ codigoQr: 'abc', hojaUrl: HOJA });
    // De la tabla no se pide la hoja (el servidor no la deja leer).
    expect(de('gimnasios.select')).toEqual([[COLUMNAS_GYM]]);
  });

  test('el super admin la guarda sin espacios, y vacía la quita', async () => {
    const { repo, de } = falso({ rpc: listar });
    expect((await repo.actualizarGimnasio('g', { hojaUrl: ` ${HOJA} ` })).hojaUrl).toBe(HOJA);
    await repo.actualizarGimnasio('g', { hojaUrl: '' });
    await repo.actualizarGimnasio('g', { hojaUrl: null });
    expect(de('gimnasios.update')).toEqual([
      [{ hoja_url: HOJA }],
      [{ hoja_url: null }],
      [{ hoja_url: null }],
    ]);
  });

  test('una dirección que no es de Google Sheets no llega al servidor', async () => {
    const { repo, llamadas } = falso({ rpc: listar });
    const promesa = repo.actualizarGimnasio('g', { hojaUrl: 'hola' });
    await esperarError(promesa, 'hoja_invalida');
    await expect(promesa).rejects.toThrow('Pega la dirección de una hoja de Google Sheets.');
    expect(llamadas).toEqual([]);
  });

  test('si el servidor la rechaza, el mismo mensaje', async () => {
    const { repo } = falso({
      tablas: {
        gimnasios: falla(
          'new row for relation "gimnasios" violates check constraint "hoja_url_de_google"',
        ),
      },
    });
    await esperarError(repo.actualizarGimnasio('g', { hojaUrl: HOJA }), 'hoja_invalida');
  });
});

describe('videos', () => {
  const tablas = {
    gimnasios: { data: GYM },
    rutinas: { data: [] },
    ejercicios: {
      data: [
        { id: 'sentadilla', nombre: 'Sentadilla', pasos: [], video_url: 'comun' },
        { id: 'prensa', nombre: 'Prensa', pasos: [], video_url: null },
      ],
    },
    videos_gym: { data: [{ ejercicio_id: 'sentadilla', url: 'del-gym' }] },
  };
  const video = (type = 'video/mp4', size = 1000) => ({ type, size }) as Blob;

  test('el catálogo prefiere el video del gym', async () => {
    const { repo, de } = falso({ rpc: perfil(CLIENTE), tablas });
    const { ejercicios } = await repo.catalogo();
    expect(ejercicios.sentadilla.videoUrl).toBe('del-gym');
    expect(ejercicios.prensa.videoUrl).toBeNull();
    expect(de('videos_gym.eq')).toEqual([['gimnasio_id', 'g']]);
  });

  test('videos comunes y videos de un gym', async () => {
    const { repo, de } = falso({ rpc: perfil(ADMIN), tablas });
    expect(await repo.videos(null)).toEqual({ sentadilla: 'comun' });
    expect(await repo.videos('g')).toEqual({ sentadilla: 'del-gym' });
    expect(de('videos_gym.eq')).toEqual([['gimnasio_id', 'g']]);
    expect(Object.keys((await repo.catalogo()).ejercicios)).toHaveLength(2);
    expect((await repo.ejerciciosTodos()).map((e) => e.id)).toEqual(['sentadilla', 'prensa']);
  });

  test('sube a la carpeta común o a la del gym y guarda la dirección', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(123);
    const { repo, de } = falso({ rpc: perfil(ADMIN) });
    const archivo = video('video/quicktime');
    const url = await repo.subirVideo('sentadilla', archivo, null);
    expect(url).toBe('https://x/videos/comun/sentadilla-123.mov');
    await repo.subirVideo('sentadilla', video('video/webm'), 'g');
    expect(de('upload')[0]).toEqual([
      'videos',
      'comun/sentadilla-123.mov',
      archivo,
      { contentType: 'video/quicktime', upsert: false },
    ]);
    expect(de('upload')[1][1]).toBe('g/sentadilla-123.webm');
    expect(de('rpc').filter(([nombre]) => nombre === 'poner_video')[0][1]).toEqual({
      p_ejercicio: 'sentadilla',
      p_gimnasio: null,
      p_url: url,
    });
    jest.restoreAllMocks();
  });

  test.each([
    ['de 51 MB', 'video/mp4', 51 * 1024 * 1024],
    ['que es una imagen', 'image/png', 1000],
  ])('rechaza un archivo %s sin llamar a Supabase', async (_caso, tipo, peso) => {
    const { repo, llamadas } = falso({ rpc: perfil(ADMIN) });
    await esperarError(
      repo.subirVideo('sentadilla', video(tipo, peso), null),
      'video_invalido',
      'El video debe ser MP4, WebM o MOV y pesar menos de 50 MB.',
    );
    expect(llamadas).toEqual([]);
  });

  test('quien no es super admin no sube nada; si Storage falla, no se guarda', async () => {
    const dueno = falso({ rpc: perfil(DUENO) });
    await esperarError(dueno.repo.subirVideo('sentadilla', video(), null), 'sin_permiso');
    expect(dueno.nombres()).not.toContain('upload');

    const malo = falso({ rpc: perfil(ADMIN), subida: falla('Failed to fetch') });
    await esperarError(malo.repo.subirVideo('sentadilla', video(), null), 'red');
    expect(malo.nombres()).not.toContain('rpc:poner_video');
  });
});
