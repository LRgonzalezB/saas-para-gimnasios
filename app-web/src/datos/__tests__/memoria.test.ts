// Pruebas del modo demo: sesiones, permisos, pagos, entradas e invitaciones.

import { nuevoVencimiento } from '../../dominio/membresia';
import { crearDatosDemo } from '../datosDemo';
import { ErrorApp, type CodigoError } from '../errores';
import { RepositorioMemoria } from '../memoria';

const HOY = '2026-12-21';
const QR_G1 = 'gymapp:entrada:fuerza24';

const nuevoRepo = () => new RepositorioMemoria({ hoy: () => HOY });

async function esperarError(promesa: Promise<unknown>, codigo: CodigoError) {
  await expect(promesa).rejects.toBeInstanceOf(ErrorApp);
  await expect(promesa).rejects.toMatchObject({ codigo });
}

async function como(rol: 'cliente' | 'dueno' | 'superadmin', clienteId?: string) {
  const repo = nuevoRepo();
  await repo.entrarComo(rol, clienteId);
  return repo;
}

describe('sesión', () => {
  test('las tres cuentas demo entran con su rol', async () => {
    const repo = nuevoRepo();
    expect((await repo.iniciarSesion('900000001', 'demo1234')).clienteId).toBe('c1');
    expect((await repo.iniciarSesion('900000002', 'demo1234')).rol).toBe('dueno');
    expect((await repo.iniciarSesion('+51 900 000 003', 'demo1234')).rol).toBe('superadmin');
  });

  test('contraseña mala o celular inválido', async () => {
    const repo = nuevoRepo();
    await esperarError(repo.iniciarSesion('900000002', 'mala'), 'credenciales');
    await esperarError(repo.iniciarSesion('123', 'demo1234'), 'celular_invalido');
    expect(await repo.sesionActual()).toBeNull();
  });

  test('cerrar sesión quita el acceso', async () => {
    const repo = await como('dueno');
    await repo.cerrarSesion();
    expect(await repo.sesionActual()).toBeNull();
    await esperarError(repo.clientesDelGym(), 'sin_permiso');
  });
});

describe('permisos', () => {
  test('un cliente no puede usar lo del dueño ni lo del admin', async () => {
    const repo = await como('cliente');
    await esperarError(repo.clientesDelGym(), 'sin_permiso');
    await esperarError(repo.registrarPago('c1'), 'sin_permiso');
    await esperarError(repo.gimnasios(), 'sin_permiso');
  });

  test('el dueño no usa lo del cliente ni lo del admin', async () => {
    const repo = await como('dueno');
    await esperarError(repo.miCliente(), 'sin_permiso');
    await esperarError(repo.actualizarGimnasio('g1', { pagadoMes: false }), 'sin_permiso');
  });

  test('cambiar lo que devuelve el repositorio no cambia los datos', async () => {
    const repo = await como('cliente');
    const cliente = await repo.miCliente();
    cliente.vence = '2030-01-01';
    (await repo.miGimnasio()).equipo.push('pesas rusas');
    expect((await repo.miCliente()).vence).toBe('2027-01-02');
    expect((await repo.miGimnasio()).equipo).not.toContain('pesas rusas');
  });
});

describe('dueño', () => {
  test('ve los 12 clientes de su gym', async () => {
    const repo = await como('dueno');
    expect(await repo.clientesDelGym()).toHaveLength(12);
    expect((await repo.miGimnasio()).nombre).toBe('Gym Fuerza Barrio');
  });

  test('no puede cobrar a un cliente que no es de su gym', async () => {
    const repo = await como('dueno');
    await esperarError(repo.registrarPago('c99'), 'sin_permiso');
  });
});

describe('pagos', () => {
  const venceDe = async (repo: RepositorioMemoria, id: string) =>
    (await repo.clientesDelGym()).find((c) => c.id === id)?.vence;

  // La demo sin pagos de ejemplo, para contar solo los de la prueba.
  async function sinPagos(hoy: () => string = () => HOY) {
    const datos = crearDatosDemo(HOY);
    datos.pagos = [];
    const repo = new RepositorioMemoria({ datos, hoy });
    await repo.entrarComo('dueno');
    return repo;
  }

  // Un segundo gym con su dueño (y vuelve a entrar como super admin).
  async function entrarComoOtroDueno(repo: RepositorioMemoria) {
    await repo.entrarComo('superadmin');
    const { invitacion } = await repo.crearGimnasio({
      nombre: 'Otro',
      mensualidad: 50,
      cuotaSaas: 100,
      celularDueno: '955555555',
    });
    await repo.canjearInvitacion(invitacion.codigo, '955555555', 'demo1234', 'Otro dueño');
  }

  test('registrar un pago guarda sus datos y mueve el vencimiento', async () => {
    const repo = await sinPagos();
    const pago = await repo.registrarPago('c2');
    expect(pago).toEqual({
      id: expect.any(String),
      clienteId: 'c2',
      nombreCliente: 'Carlos Huamán',
      monto: 70,
      fecha: HOY,
      venceAntes: '2026-12-17',
      venceDespues: '2027-01-20',
      anulado: false,
    });
    expect(await venceDe(repo, 'c2')).toBe('2027-01-20');
    expect(await repo.pagos(HOY, HOY)).toEqual([pago]);
  });

  test('otro gym no ve el pago ni lo puede anular', async () => {
    const repo = await sinPagos();
    const { id } = await repo.registrarPago('c2');
    await entrarComoOtroDueno(repo);
    expect(await repo.pagos(HOY, HOY)).toEqual([]);
    await esperarError(repo.anularPago(id), 'sin_permiso');
  });

  test('anular devuelve el vencimiento de antes y marca el pago', async () => {
    const repo = await sinPagos();
    const { id } = await repo.registrarPago('c2');
    await repo.anularPago(id);
    expect(await venceDe(repo, 'c2')).toBe('2026-12-17');
    expect(await repo.pagos(HOY, HOY)).toMatchObject([{ id, anulado: true }]);
  });

  test('solo se anula el último pago no anulado del cliente', async () => {
    const repo = await sinPagos();
    const primero = await repo.registrarPago('c2');
    const segundo = await repo.registrarPago('c2');
    await esperarError(repo.anularPago(primero.id), 'pago_no_es_el_ultimo');
    await expect(repo.anularPago(primero.id)).rejects.toThrow(
      'Ese pago ya no es el último de este cliente. Revisa la lista.',
    );
    expect(await venceDe(repo, 'c2')).toBe(segundo.venceDespues);

    await repo.anularPago(segundo.id);
    await esperarError(repo.anularPago(segundo.id), 'pago_no_es_el_ultimo');
    // Anulado el segundo, el primero vuelve a ser el último.
    await repo.anularPago(primero.id);
    expect(await venceDe(repo, 'c2')).toBe('2026-12-17');
  });

  test('un pago que no existe no se puede anular', async () => {
    const repo = await sinPagos();
    await esperarError(repo.anularPago('nada'), 'sin_permiso');
  });

  test('el cliente y el super admin no usan los pagos del dueño', async () => {
    const repo = await sinPagos();
    const { id } = await repo.registrarPago('c2');
    for (const rol of ['cliente', 'superadmin'] as const) {
      await repo.entrarComo(rol);
      await esperarError(repo.pagos(HOY, HOY), 'sin_permiso');
      await esperarError(repo.anularPago(id), 'sin_permiso');
    }
  });

  test('pagos: solo las fechas pedidas (incluidas), anulados también, el más nuevo primero', async () => {
    let hoy = '2026-11-30';
    const repo = await sinPagos(() => hoy);
    const viejo = await repo.registrarPago('c2');
    hoy = HOY;
    const borrado = await repo.registrarPago('c5');
    await repo.anularPago(borrado.id);
    const nuevo = await repo.registrarPago('c5');
    const ids = async (desde: string, hasta: string) =>
      (await repo.pagos(desde, hasta)).map((p) => p.id);

    expect(await ids('2026-12-01', '2026-12-31')).toEqual([nuevo.id, borrado.id]);
    expect(await ids('2026-11-30', HOY)).toEqual([nuevo.id, borrado.id, viejo.id]);
    expect(await ids('2026-11-30', '2026-11-30')).toEqual([viejo.id]);
    expect(await ids('2026-12-01', '2026-12-20')).toEqual([]);
  });

  test('gym suspendido: no cobra, no anula ni ve pagos', async () => {
    const repo = await sinPagos();
    const { id } = await repo.registrarPago('c2');
    await repo.entrarComo('superadmin');
    await repo.actualizarGimnasio('g1', { activo: false });
    await repo.entrarComo('dueno');
    await esperarError(repo.registrarPago('c2'), 'suspendido');
    await esperarError(repo.anularPago(id), 'suspendido');
    await esperarError(repo.pagos(HOY, HOY), 'suspendido');
  });

  test.each(['2026-12-01', HOY, '2026-12-31'])(
    'la demo trae pagos de este mes y del anterior, uno anulado (hoy %s)',
    async (hoy) => {
      const repo = new RepositorioMemoria({ hoy: () => hoy });
      await repo.entrarComo('dueno');
      const pagos = await repo.pagos('2026-11-01', hoy);
      expect(pagos).toHaveLength(8);
      expect(pagos.filter((p) => p.anulado)).toHaveLength(1);
      expect(pagos.some((p) => !p.anulado && p.fecha >= '2026-12-01')).toBe(true);
      expect(pagos.some((p) => !p.anulado && p.fecha < '2026-12-01')).toBe(true);
      // Cada pago sigue la regla real: lo que venza más tarde (antes o hoy) + 30.
      for (const pago of pagos) {
        expect(pago.venceDespues).toBe(nuevoVencimiento(pago.venceAntes, pago.fecha));
      }
      // El vencimiento de cada cliente es el de su último pago sin anular.
      const clientes = await repo.clientesDelGym();
      for (const pago of pagos.filter((p) => !p.anulado && p.fecha >= '2026-12-01')) {
        expect(clientes.find((c) => c.id === pago.clienteId)?.vence).toBe(pago.venceDespues);
      }
    },
  );
});

describe('entrada con QR', () => {
  test('cuenta una sola asistencia al día', async () => {
    const repo = await como('cliente');
    expect(await repo.asistenciasDelMes()).toBe(4);
    expect(await repo.registrarEntrada(QR_G1)).toEqual({
      ok: true,
      nombre: 'Lucía Ramos',
      diasRestantes: 12,
      nueva: true,
      asistenciasMes: 5,
    });
    expect(await repo.registrarEntrada(QR_G1)).toMatchObject({ ok: true, nueva: false });
    expect(await repo.asistenciasDelMes()).toBe(5);
  });

  test('rechaza el QR de otro gym y un texto cualquiera', async () => {
    const repo = await como('cliente');
    expect(await repo.registrarEntrada('gymapp:entrada:otro')).toMatchObject({
      ok: false,
      motivo: 'otro_gym',
    });
    expect(await repo.registrarEntrada('hola')).toMatchObject({ ok: false, motivo: 'qr_invalido' });
    expect(await repo.asistenciasDelMes()).toBe(4);
  });

  test('con la mensualidad vencida no suma', async () => {
    const repo = await como('cliente', 'c2');
    expect(await repo.registrarEntrada(QR_G1)).toEqual({
      ok: false,
      motivo: 'vencida',
      nombre: 'Carlos Huamán',
      vence: '2026-12-17',
    });
    expect(await repo.asistenciasDelMes()).toBe(0);
  });

  test('el día que vence todavía entra', async () => {
    const repo = await como('cliente', 'c8');
    expect(await repo.registrarEntrada(QR_G1)).toMatchObject({ ok: true, diasRestantes: 0 });
  });
});

describe('rutinas y progreso', () => {
  test('catálogo completo y elegir otra rutina', async () => {
    const repo = await como('cliente');
    const { rutinas, ejercicios } = await repo.catalogo();
    expect(rutinas).toHaveLength(4);
    expect(Object.keys(ejercicios)).toHaveLength(11);
    expect(rutinas[0].dias[0].ejercicios[0]).toEqual({ ejercicioId: 'sentadilla', series: '4 × 10' });
    await repo.elegirRutina('cal-ini');
    expect((await repo.miCliente()).rutinaId).toBe('cal-ini');
    await esperarError(repo.elegirRutina('no-existe'), 'desconocido');
  });

  test('guardar progreso rechaza peso, repeticiones o ejercicio malos', async () => {
    const repo = await como('cliente');
    await esperarError(repo.guardarProgreso('sentadilla', -1, 8), 'desconocido');
    await esperarError(repo.guardarProgreso('sentadilla', 50, 0), 'desconocido');
    await esperarError(repo.guardarProgreso('sentadilla', Number.NaN, 8), 'desconocido');
    await esperarError(repo.guardarProgreso('sentadilla', 50, Number.NaN), 'desconocido');
    await esperarError(repo.guardarProgreso('no-existe', 50, 8), 'desconocido');
    await expect(repo.guardarProgreso('sentadilla', -1, 8)).rejects.toThrow(
      'Revisa el peso y las repeticiones',
    );
    expect(await repo.miProgreso()).toHaveLength(4);
  });

  test('guardar progreso lo agrega con la fecha de hoy', async () => {
    const repo = await como('cliente');
    expect(await repo.miProgreso()).toHaveLength(4);
    const nuevo = await repo.guardarProgreso('sentadilla', 55, 8);
    expect(nuevo).toMatchObject({ clienteId: 'c1', pesoKg: 55, reps: 8, fecha: HOY });
    expect(await repo.miProgreso()).toContainEqual(nuevo);
  });

  test('el progreso llega con lo último anotado primero', async () => {
    const repo = await como('cliente');
    const antes = await repo.guardarProgreso('press', 30, 8);
    const despues = await repo.guardarProgreso('press', 35, 6);
    expect((await repo.miProgreso()).slice(0, 2)).toEqual([despues, antes]);
  });
});

describe('invitaciones', () => {
  test('invitar, canjear sin sesión previa y no poder reusar el código', async () => {
    const repo = await como('dueno');
    const { codigo } = await repo.invitarCliente('Ana', '987654321');
    expect(codigo).toHaveLength(6);
    await repo.cerrarSesion();

    const sesion = await repo.canjearInvitacion(codigo, '987654321', 'clave123', 'Ana');
    expect(sesion).toMatchObject({ rol: 'cliente', nombre: 'Ana', gimnasioId: 'g1' });
    expect(await repo.miCliente()).toMatchObject({ nombre: 'Ana', vence: HOY, rutinaId: null });
    expect((await repo.iniciarSesion('987654321', 'clave123')).clienteId).toBe(sesion.clienteId);
    await esperarError(
      repo.canjearInvitacion(codigo, '987654321', 'clave123', 'Ana'),
      'codigo_invalido',
    );
  });

  test('celular inválido, código de otro celular y contraseña corta', async () => {
    const repo = await como('dueno');
    await esperarError(repo.invitarCliente('Ana', '123'), 'celular_invalido');
    const { codigo } = await repo.invitarCliente('Ana', '987654321');
    await esperarError(
      repo.canjearInvitacion(codigo, '912345678', 'clave123', 'Ana'),
      'codigo_invalido',
    );
    await esperarError(
      repo.canjearInvitacion(codigo, '987654321', '123', 'Ana'),
      'credenciales',
    );
  });

  test('un celular que ya tiene cuenta no puede canjear otra', async () => {
    const repo = await como('dueno');
    const primera = await repo.invitarCliente('Ana', '987654321');
    const segunda = await repo.invitarCliente('Ana', '987654321');
    await repo.canjearInvitacion(primera.codigo, '987654321', 'clave123', 'Ana');
    const promesa = repo.canjearInvitacion(segunda.codigo, '987654321', 'clave123', 'Ana');
    // El mismo código que da el servidor (celular_en_uso → celular_invalido).
    await esperarError(promesa, 'celular_invalido');
    await expect(promesa).rejects.toThrow('Ese celular ya tiene una cuenta');
  });

  test('no se invita a un celular que ya tiene cuenta', async () => {
    const repo = await como('dueno');
    const promesa = repo.invitarCliente('Lucía', '900000001');
    await esperarError(promesa, 'celular_invalido');
    await expect(promesa).rejects.toThrow('Ese celular ya tiene una cuenta');
  });

  test('la invitación guarda el nombre y se usa si el cliente no escribe uno', async () => {
    const repo = await como('dueno');
    const invitacion = await repo.invitarCliente('  Ana  ', '987654321');
    expect(invitacion.nombre).toBe('Ana');
    await repo.canjearInvitacion(invitacion.codigo, '987654321', 'clave123', '  ');
    expect((await repo.miCliente()).nombre).toBe('Ana');
  });
});

describe('cliente agregado por el dueño', () => {
  test('aparece en la lista de pagos apenas se le invita, con vence = hoy', async () => {
    const repo = await como('dueno');
    await repo.invitarCliente('  Ana  ', '987654321');
    const clientes = await repo.clientesDelGym();
    expect(clientes).toHaveLength(13);
    expect(clientes).toContainEqual(
      expect.objectContaining({ nombre: 'Ana', celular: '987654321', vence: HOY, gimnasioId: 'g1' }),
    );
  });

  test('al canjear usa esa misma ficha (no crea otra)', async () => {
    const repo = await como('dueno');
    const { codigo } = await repo.invitarCliente('Ana', '987654321');
    const ficha = (await repo.clientesDelGym()).find((c) => c.celular === '987654321');
    const sesion = await repo.canjearInvitacion(codigo, '987654321', 'clave123', 'Ana');
    expect(sesion.clienteId).toBe(ficha?.id);
    await repo.entrarComo('dueno');
    expect(await repo.clientesDelGym()).toHaveLength(13);
  });

  test('volver a invitar el mismo celular usa la misma ficha', async () => {
    const repo = await como('dueno');
    const primera = await repo.invitarCliente('Ana', '987654321');
    const segunda = await repo.invitarCliente('Ana', '987654321');
    expect(segunda.codigo).not.toBe(primera.codigo);
    expect(await repo.clientesDelGym()).toHaveLength(13);
    const sesion = await repo.canjearInvitacion(segunda.codigo, '987654321', 'clave123', 'Ana');
    await repo.entrarComo('dueno');
    const ficha = (await repo.clientesDelGym()).find((c) => c.celular === '987654321');
    expect(sesion.clienteId).toBe(ficha?.id);
  });
});

describe('super admin', () => {
  test('ve 3 gyms y crea uno con invitación para el dueño', async () => {
    const repo = await como('superadmin');
    expect(await repo.gimnasios()).toHaveLength(3);
    const { gimnasio, invitacion } = await repo.crearGimnasio({
      nombre: 'Nuevo',
      mensualidad: 80,
      cuotaSaas: 150,
      celularDueno: '987000111',
    });
    expect(gimnasio).toMatchObject({ activo: true, pagadoMes: false, equipo: [] });
    expect(invitacion).toMatchObject({ rol: 'dueno', gimnasioId: gimnasio.id });
    expect(await repo.gimnasios()).toHaveLength(4);

    const sesion = await repo.canjearInvitacion(invitacion.codigo, '987000111', 'clave123', 'Rosa');
    expect(sesion).toEqual({ rol: 'dueno', nombre: 'Rosa', gimnasioId: gimnasio.id, clienteId: null });
    expect(await repo.clientesDelGym()).toEqual([]);
  });

  test('no crea el gym si el celular del dueño ya tiene cuenta', async () => {
    const repo = await como('superadmin');
    const datos = { nombre: 'Malo', mensualidad: 80, cuotaSaas: 150, celularDueno: '900000002' };
    await esperarError(repo.crearGimnasio(datos), 'celular_invalido');
    expect(await repo.gimnasios()).toHaveLength(3);
  });

  test('no crea el gym si el celular del dueño es inválido', async () => {
    const repo = await como('superadmin');
    const datos = { nombre: 'Malo', mensualidad: 80, cuotaSaas: 150, celularDueno: '1' };
    await esperarError(repo.crearGimnasio(datos), 'celular_invalido');
    expect(await repo.gimnasios()).toHaveLength(3);
  });

  test('suspender un gym bloquea a su cliente y a su dueño', async () => {
    const repo = await como('superadmin');
    expect((await repo.actualizarGimnasio('g1', { activo: false })).activo).toBe(false);
    await repo.entrarComo('cliente');
    await esperarError(repo.miCliente(), 'suspendido');
    await esperarError(repo.registrarEntrada(QR_G1), 'suspendido');
    await esperarError(repo.catalogo(), 'suspendido');
    await repo.entrarComo('dueno');
    await esperarError(repo.clientesDelGym(), 'suspendido');
    await esperarError(repo.catalogo(), 'suspendido');
  });

  test('el super admin ve el catálogo aunque no tenga gym', async () => {
    const repo = await como('superadmin');
    expect((await repo.catalogo()).rutinas).toHaveLength(4);
  });
});

describe('pago del servicio (super admin)', () => {
  test('un gym que pagó el mes pasado aparece como que debe', async () => {
    const datos = crearDatosDemo(HOY);
    datos.gimnasios[0].pagadoMesDe = '2026-11';
    const repo = new RepositorioMemoria({ datos, hoy: () => HOY });
    await repo.entrarComo('superadmin');
    expect((await repo.gimnasios())[0].pagadoMes).toBe(false);
  });

  test('"pagado" vale solo para el mes en que se marcó', async () => {
    let hoy = HOY;
    const repo = new RepositorioMemoria({ hoy: () => hoy });
    await repo.entrarComo('superadmin');
    expect((await repo.actualizarGimnasio('g2', { pagadoMes: true })).pagadoMes).toBe(true);
    hoy = '2027-01-02';
    expect((await repo.gimnasios())[1].pagadoMes).toBe(false);
  });

  test('se puede quitar el pagado', async () => {
    const repo = await como('superadmin');
    expect((await repo.gimnasios())[0].pagadoMes).toBe(true);
    expect((await repo.actualizarGimnasio('g1', { pagadoMes: false })).pagadoMes).toBe(false);
    expect((await repo.gimnasios())[0].pagadoMes).toBe(false);
  });
});

describe('hoja de Google (super admin)', () => {
  const HOJA = 'https://docs.google.com/spreadsheets/d/1AbC-d_E2/edit?gid=0';

  test('guarda la dirección (sin espacios) y el dueño la ve', async () => {
    const repo = await como('superadmin');
    expect((await repo.actualizarGimnasio('g1', { hojaUrl: `  ${HOJA} ` })).hojaUrl).toBe(HOJA);
    await repo.entrarComo('dueno');
    expect((await repo.miGimnasio()).hojaUrl).toBe(HOJA);
  });

  test('el cliente no la recibe', async () => {
    const repo = await como('superadmin');
    await repo.actualizarGimnasio('g1', { hojaUrl: HOJA });
    await repo.entrarComo('cliente');
    expect((await repo.miGimnasio()).hojaUrl).toBeNull();
  });

  test('vacía la quita', async () => {
    const repo = await como('superadmin');
    await repo.actualizarGimnasio('g1', { hojaUrl: HOJA });
    expect((await repo.actualizarGimnasio('g1', { hojaUrl: '  ' })).hojaUrl).toBeNull();
    await repo.actualizarGimnasio('g1', { hojaUrl: HOJA });
    expect((await repo.actualizarGimnasio('g1', { hojaUrl: null })).hojaUrl).toBeNull();
  });

  test('una dirección que no es de Google Sheets se rechaza', async () => {
    const repo = await como('superadmin');
    const promesa = repo.actualizarGimnasio('g1', { hojaUrl: 'https://otra.com/hoja' });
    await esperarError(promesa, 'hoja_invalida');
    await expect(promesa).rejects.toThrow('Pega la dirección de una hoja de Google Sheets.');
    expect((await repo.gimnasios())[0].hojaUrl).toBeNull();
  });

  test('el dueño no la puede cambiar', async () => {
    const repo = await como('dueno');
    await esperarError(repo.actualizarGimnasio('g1', { hojaUrl: HOJA }), 'sin_permiso');
  });
});

describe('dar de baja', () => {
  test('el cliente dado de baja ya no sale en la lista del dueño', async () => {
    const repo = await como('dueno');
    await repo.darDeBaja('c2');
    const clientes = await repo.clientesDelGym();
    expect(clientes).toHaveLength(11);
    expect(clientes.map((c) => c.id)).not.toContain('c2');
  });

  test('un cliente dado de baja no puede marcar su entrada', async () => {
    const repo = await como('dueno');
    await repo.darDeBaja('c1');
    await repo.entrarComo('cliente', 'c1');
    await esperarError(repo.registrarEntrada(QR_G1), 'sin_permiso');
    expect(await repo.asistenciasDelMes()).toBe(4);
  });

  test('solo el dueño de ese gym puede dar de baja', async () => {
    await esperarError((await como('dueno')).darDeBaja('c99'), 'sin_permiso');
    await esperarError((await como('cliente')).darDeBaja('c2'), 'sin_permiso');
    await esperarError((await como('superadmin')).darDeBaja('c2'), 'sin_permiso');
  });

  test('volver a invitarlo lo devuelve a la lista con su misma ficha', async () => {
    const repo = await como('dueno');
    const carlos = (await repo.clientesDelGym()).find((c) => c.id === 'c2');
    await repo.darDeBaja('c2');
    await repo.invitarCliente('Carlos', carlos?.celular ?? '');
    const clientes = await repo.clientesDelGym();
    expect(clientes).toHaveLength(12);
    expect(clientes.map((c) => c.id)).toContain('c2');
  });
});

describe('videos', () => {
  const video = (type = 'video/mp4', size = 1000) => ({ type, size }) as Blob;

  test('el catálogo prefiere el video del gym y si no hay usa el común', async () => {
    const repo = await como('superadmin');
    const comun = await repo.subirVideo('sentadilla', video(), null);
    const prensa = await repo.subirVideo('prensa', video(), null);
    const delGym = await repo.subirVideo('sentadilla', video('video/webm'), 'g1');
    expect(comun).toMatch(/^memoria:\/\/videos\/comun\/sentadilla-\d+\.mp4$/);
    expect(delGym).toMatch(/^memoria:\/\/videos\/g1\/sentadilla-\d+\.webm$/);
    expect(await repo.videos(null)).toEqual({ sentadilla: comun, prensa });
    expect(await repo.videos('g1')).toEqual({ sentadilla: delGym });
    // El super admin no tiene gym: ve los comunes.
    expect((await repo.catalogo()).ejercicios.sentadilla.videoUrl).toBe(comun);

    await repo.entrarComo('cliente');
    const { ejercicios } = await repo.catalogo();
    expect(ejercicios.sentadilla.videoUrl).toBe(delGym);
    expect(ejercicios.prensa.videoUrl).toBe(prensa);
  });

  test('el video de otro gym no se ve', async () => {
    const repo = await como('superadmin');
    await repo.subirVideo('sentadilla', video(), 'g2');
    await repo.entrarComo('cliente');
    expect((await repo.catalogo()).ejercicios.sentadilla.videoUrl).toBeNull();
  });

  test('rechaza archivos grandes o que no son video, y ejercicios o gyms que no existen', async () => {
    const repo = await como('superadmin');
    await esperarError(repo.subirVideo('sentadilla', video('video/mp4', 51 * 1024 * 1024), null), 'video_invalido');
    await esperarError(repo.subirVideo('sentadilla', video('image/png'), null), 'video_invalido');
    await esperarError(repo.subirVideo('no-existe', video(), null), 'desconocido');
    await esperarError(repo.subirVideo('sentadilla', video(), 'g99'), 'sin_permiso');
    expect(await repo.videos(null)).toEqual({});
  });

  test('solo el super admin', async () => {
    for (const rol of ['dueno', 'cliente'] as const) {
      const repo = await como(rol);
      await esperarError(repo.subirVideo('sentadilla', video(), null), 'sin_permiso');
      await esperarError(repo.videos(null), 'sin_permiso');
      await esperarError(repo.ejerciciosTodos(), 'sin_permiso');
    }
  });

  test('todos los ejercicios, ordenados por nombre', async () => {
    const nombres = (await (await como('superadmin')).ejerciciosTodos()).map((e) => e.nombre);
    expect(nombres).toHaveLength(11);
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b)));
  });
});
