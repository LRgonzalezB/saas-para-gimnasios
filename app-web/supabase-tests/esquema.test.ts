/**
 * Pruebas del esquema de Supabase (tablas, reglas por fila y funciones) sobre
 * PGlite, un Postgres que corre dentro de Node. Cada prueba usa una base nueva.
 *
 * @jest-environment node
 */
/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite, type PGliteInterface } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const RAIZ = join(__dirname, '..', '..');
const ARCHIVOS_SQL = [
  join(__dirname, 'auth-simulado.sql'),
  join(RAIZ, 'supabase', 'migrations', '20261221000000_esquema.sql'),
  join(RAIZ, 'supabase', 'migrations', '20261222000000_pagos_videos_hoja.sql'),
  join(RAIZ, 'supabase', 'seed.sql'),
];

// La base con el esquema y el catálogo se arma una sola vez; cada prueba
// trabaja sobre una copia nueva (clone), así ninguna ve lo que hizo otra.
let base: PGlite;
let db: PGliteInterface;

beforeAll(async () => {
  base = new PGlite({ extensions: { pgcrypto } });
  for (const archivo of ARCHIVOS_SQL) {
    await base.exec(readFileSync(archivo, 'utf8'));
  }
});

beforeEach(async () => {
  db = await base.clone();
});

afterEach(async () => {
  await db.close();
});

afterAll(async () => {
  await base.close();
});

// Código de la puerta: 8 letras o números que no se confunden (sin i, l, o, 0, 1).
const CODIGO_QR = /^[abcdefghjkmnpqrstuvwxyz23456789]{8}$/;

// ---------- Ayudas ----------

// Una fila (o la primera) de la consulta.
async function fila<T = Record<string, any>>(sql: string, valores: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, valores);
  return rows[0];
}

// Entra como un usuario con sesión: las reglas por fila se le aplican.
async function como(uid: string) {
  await db.exec(`reset role; set request.jwt.claim.sub = '${uid}'; set role authenticated;`);
}

// Vuelve a ser el administrador de la base (sin reglas por fila).
async function comoAdmin() {
  await db.exec(`reset role; reset request.jwt.claim.sub;`);
}

// Crea un usuario de Supabase Auth con el correo sintético del celular.
async function crearUsuario(celular: string): Promise<string> {
  await comoAdmin();
  const { id } = await fila<{ id: string }>(
    `insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id`,
    [`${celular}@usuarios.gymapp.local`],
  );
  return id;
}

// Crea un usuario de Supabase Auth con un correo cualquiera (no sintético).
async function crearUsuarioConCorreo(correo: string): Promise<string> {
  await comoAdmin();
  const { id } = await fila<{ id: string }>(
    `insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id`,
    [correo],
  );
  return id;
}

async function crearSuperadmin(): Promise<string> {
  const id = await crearUsuario('900000003');
  await db.query(`insert into perfiles (id, rol, nombre) values ($1, 'superadmin', 'F')`, [id]);
  return id;
}

// Un gym con su dueño ya registrado.
async function crearGymConDueno(admin: string, nombre: string, celularDueno: string) {
  await como(admin);
  const { r } = await fila<{ r: { gimnasio_id: string; codigo: string } }>(
    `select crear_gimnasio($1, 70, 180, $2) as r`,
    [nombre, celularDueno],
  );
  const dueno = await crearUsuario(celularDueno);
  await como(dueno);
  await db.query(`select canjear_invitacion($1, 'Dueño')`, [r.codigo]);
  return { gimnasioId: r.gimnasio_id, dueno };
}

// El dueño invita a un cliente y el cliente canjea el código.
async function crearCliente(dueno: string, nombre: string, celular: string) {
  await como(dueno);
  const { codigo } = await fila<{ codigo: string }>(`select invitar_cliente($1, $2) as codigo`, [
    nombre,
    celular,
  ]);
  const usuario = await crearUsuario(celular);
  await como(usuario);
  const perfil = await fila<{ cliente_id: string }>(
    `select * from canjear_invitacion($1, $2)`,
    [codigo, nombre],
  );
  return { usuario, clienteId: perfil.cliente_id };
}

async function fijarVence(clienteId: string, diasDesdeHoy: number) {
  await comoAdmin();
  await db.query(`update clientes set vence = hoy_lima() + $2::int where id = $1`, [
    clienteId,
    diasDesdeHoy,
  ]);
}

async function codigoQr(gimnasioId: string): Promise<string> {
  await comoAdmin();
  return (await fila<{ codigo_qr: string }>(`select codigo_qr from gimnasios where id = $1`, [gimnasioId]))
    .codigo_qr;
}

// Escenario común: super admin, gym A con dueño y una clienta (Ana).
async function escenario() {
  const admin = await crearSuperadmin();
  const gymA = await crearGymConDueno(admin, 'Gym A', '987654321');
  const ana = await crearCliente(gymA.dueno, 'Ana', '912345678');
  return { admin, gymA, ana };
}

// ---------- Pruebas ----------

describe('catálogo (seed)', () => {
  test('cada día de rutina lleva el día de la semana que dice su nombre', async () => {
    const semana = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const { rows } = await db.query<{ nombre: string; dia_semana: number }>(
      `select d ->> 'nombre' as nombre, (d ->> 'dia_semana')::int as dia_semana
         from rutinas, jsonb_array_elements(dias) as d`,
    );
    expect(rows).toHaveLength(9);
    for (const { nombre, dia_semana } of rows) {
      expect(dia_semana).toBe(semana.indexOf(nombre.split(' ')[0]));
    }
  });

  test('11 ejercicios y 4 rutinas con los días en snake_case', async () => {
    const { admin } = await escenario();
    await como(admin);
    expect((await fila(`select count(*)::int as n from ejercicios`)).n).toBe(11);
    expect((await fila(`select count(*)::int as n from rutinas`)).n).toBe(4);
    const { dia } = await fila(`select dias -> 0 as dia from rutinas where id = 'hip-ini'`);
    expect(dia.nombre).toBe('Lunes · Piernas');
    expect(dia.ejercicios[0]).toEqual({ ejercicio_id: 'sentadilla', series: '4 × 10' });
  });

  test('lo ve un cliente de un gym activo; sin perfil no ve nada', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    expect((await fila(`select count(*)::int as n from ejercicios`)).n).toBe(11);
    const extrano = await crearUsuario('955555555');
    await como(extrano);
    expect((await fila(`select count(*)::int as n from rutinas`)).n).toBe(0);
  });
});

describe('crear gimnasio e invitación del dueño', () => {
  test('el super admin crea un gym y recibe un código de 6 caracteres', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    const { r } = await fila(`select crear_gimnasio('Gym A', 70, 180, '987654321') as r`);
    expect(r.codigo).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    const gym = await fila(`select * from listar_gimnasios() where id = $1`, [r.gimnasio_id]);
    expect(gym).toMatchObject({
      nombre: 'Gym A',
      activo: true,
      pagado_mes_de: null,
      pagado_mes: false,
      equipo: [],
    });
    expect(gym.codigo_qr).toMatch(CODIGO_QR);
  });

  test('el dueño canjea su código; otro celular no puede', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    const { r } = await fila(`select crear_gimnasio('Gym A', 70, 180, '987654321') as r`);

    const otro = await crearUsuario('911111111');
    await como(otro);
    await expect(db.query(`select canjear_invitacion($1, 'Intruso')`, [r.codigo])).rejects.toThrow(
      'codigo_invalido',
    );

    const dueno = await crearUsuario('987654321');
    await como(dueno);
    const perfil = await fila(`select * from canjear_invitacion($1, 'Rosa')`, [
      r.codigo.toLowerCase(),
    ]);
    expect(perfil).toMatchObject({ rol: 'dueno', nombre: 'Rosa', gimnasio_id: r.gimnasio_id });
    expect(await fila(`select * from mi_perfil()`)).toMatchObject({ id: dueno, rol: 'dueno' });
  });

  test('un correo que no es el sintético no canjea, aunque empiece por el celular', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    const { r } = await fila(`select crear_gimnasio('Gym A', 70, 180, '987654321') as r`);
    const intruso = await crearUsuarioConCorreo('987654321@evil.com');
    await como(intruso);
    await expect(db.query(`select canjear_invitacion($1, 'Intruso')`, [r.codigo])).rejects.toThrow(
      'codigo_invalido',
    );
    // Ese correo tampoco cuenta como "celular con cuenta": el dueño real sí puede invitar/crear.
    await como(admin);
    await expect(db.query(`select crear_gimnasio('Gym B', 70, 180, '987654321')`)).resolves.toBeDefined();
  });

  test('el correo sintético se compara sin importar mayúsculas', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    const { r } = await fila(`select crear_gimnasio('Gym A', 70, 180, '987654321') as r`);
    const dueno = await crearUsuarioConCorreo('987654321@USUARIOS.GymApp.local');
    await como(admin);
    await expect(db.query(`select crear_gimnasio('Gym B', 70, 180, '987654321')`)).rejects.toThrow(
      'celular_en_uso',
    );
    await como(dueno);
    expect(await fila(`select rol from canjear_invitacion($1, 'Rosa')`, [r.codigo])).toEqual({
      rol: 'dueno',
    });
  });

  test('el código no se puede usar dos veces', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    const { r } = await fila(`select crear_gimnasio('Gym A', 70, 180, '987654321') as r`);
    const dueno = await crearUsuario('987654321');
    await como(dueno);
    await db.query(`select canjear_invitacion($1, 'Rosa')`, [r.codigo]);
    await expect(db.query(`select canjear_invitacion($1, 'Rosa')`, [r.codigo])).rejects.toThrow();
  });

  test('rechaza un celular inválido o que ya tiene cuenta, sin crear el gym', async () => {
    const admin = await crearSuperadmin();
    await como(admin);
    await expect(db.query(`select crear_gimnasio('X', 70, 180, '123')`)).rejects.toThrow(
      'celular_invalido',
    );
    await expect(db.query(`select crear_gimnasio('X', 70, 180, '900000003')`)).rejects.toThrow(
      'celular_en_uso',
    );
    expect((await fila(`select count(*)::int as n from gimnasios`)).n).toBe(0);
  });

  test('solo el super admin crea gyms', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    await expect(db.query(`select crear_gimnasio('X', 70, 180, '944444444')`)).rejects.toThrow(
      'sin_permiso',
    );
  });
});

describe('dueño', () => {
  test('invita a un cliente: empieza con vence = hoy y el nombre de la invitación', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    const cliente = await fila(
      `select nombre, celular, (vence = hoy_lima()) as vence_hoy, rutina_id from clientes`,
    );
    expect(cliente).toEqual({ nombre: 'Ana', celular: '912345678', vence_hoy: true, rutina_id: null });
    expect(await fila(`select * from mi_perfil()`)).toMatchObject({
      rol: 'cliente',
      cliente_id: ana.clienteId,
    });
  });

  test('el cliente invitado ya aparece en la lista del dueño, antes de crear su cuenta', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    const { codigo } = await fila(`select invitar_cliente('  Beto  ', '933333333') as codigo`);
    const beto = await fila(
      `select id, nombre, (vence = hoy_lima()) as vence_hoy from clientes where celular = '933333333'`,
    );
    expect(beto).toMatchObject({ nombre: 'Beto', vence_hoy: true });
    expect((await fila(`select cliente_id from invitaciones where codigo = $1`, [codigo])).cliente_id).toBe(
      beto.id,
    );

    // Al canjear usa esa misma ficha: no se crea otra.
    const usuario = await crearUsuario('933333333');
    await como(usuario);
    expect((await fila(`select cliente_id from canjear_invitacion($1, 'Beto')`, [codigo])).cliente_id).toBe(
      beto.id,
    );
    await como(gymA.dueno);
    expect((await fila(`select count(*)::int as n from clientes`)).n).toBe(2);
  });

  test('volver a invitar un celular sin cuenta usa la misma ficha', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    const primera = await fila(`select invitar_cliente('Beto', '933333333') as codigo`);
    const segunda = await fila(`select invitar_cliente('Beto', '933333333') as codigo`);
    expect(segunda.codigo).not.toBe(primera.codigo);
    expect(
      (await fila(`select count(*)::int as n from clientes where celular = '933333333'`)).n,
    ).toBe(1);
    const { n } = await fila(
      `select count(distinct cliente_id)::int as n from invitaciones where celular = '933333333'`,
    );
    expect(n).toBe(1);
  });

  test('si el cliente no escribe nombre, queda el de la invitación', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    const { codigo } = await fila(`select invitar_cliente('Beto', '933333333') as codigo`);
    expect(codigo).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    const beto = await crearUsuario('933333333');
    await como(beto);
    expect(await fila(`select nombre from canjear_invitacion($1, '  ')`, [codigo])).toEqual({
      nombre: 'Beto',
    });
  });

  test('no invita a un celular inválido o que ya tiene cuenta', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    await expect(db.query(`select invitar_cliente('X', '812345678')`)).rejects.toThrow(
      'celular_invalido',
    );
    await expect(db.query(`select invitar_cliente('Ana', '912345678')`)).rejects.toThrow(
      'celular_en_uso',
    );
  });

  test('un pago con días restantes suma 30 al vencimiento', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, 5);
    await como(gymA.dueno);
    const { r, despues } = await fila(
      `select registrar_pago($1) as r, (hoy_lima() + 35)::text as despues`,
      [ana.clienteId],
    );
    expect(r.vence_despues).toBe(despues);
  });

  test('no ve ni cobra a los clientes de otro gym', async () => {
    const { admin, gymA, ana } = await escenario();
    const gymB = await crearGymConDueno(admin, 'Gym B', '922222222');
    await crearCliente(gymB.dueno, 'Bruno', '966666666');
    await crearCliente(gymB.dueno, 'Bea', '977777777');

    await como(gymA.dueno);
    expect((await fila(`select count(*)::int as n from clientes`)).n).toBe(1);
    await como(gymB.dueno);
    expect((await fila(`select count(*)::int as n from clientes`)).n).toBe(2);
    await expect(db.query(`select registrar_pago($1)`, [ana.clienteId])).rejects.toThrow(
      'sin_permiso',
    );
    await expect(db.query(`select dar_de_baja($1)`, [ana.clienteId])).rejects.toThrow('sin_permiso');
  });

  test('obtiene el código QR de su gym con codigo_qr_de_mi_gym()', async () => {
    const { gymA } = await escenario();
    const qr = await codigoQr(gymA.gimnasioId);
    await como(gymA.dueno);
    expect((await fila(`select codigo_qr_de_mi_gym() as qr`)).qr).toBe(qr);
  });

  test('no puede listar todos los gyms', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    await expect(db.query(`select * from listar_gimnasios()`)).rejects.toThrow('sin_permiso');
  });

  test('no puede cambiar su gimnasio (ni marcarlo pagado ni activarlo)', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    expect((await fila(`select count(*)::int as n from gimnasios`)).n).toBe(1);
    const r = await db.query(`update gimnasios set pagado_mes_de = '2026-12'`);
    expect(r.affectedRows).toBe(0);
  });
});

// El dueño cobra a un cliente y recibe el pago guardado.
async function pagar(dueno: string, clienteId: string) {
  await como(dueno);
  return (await fila<{ r: Record<string, any> }>(`select registrar_pago($1) as r`, [clienteId])).r;
}

async function venceDe(clienteId: string): Promise<string> {
  await comoAdmin();
  return (await fila(`select vence::text as vence from clientes where id = $1`, [clienteId])).vence;
}

// Hoy en Lima más (o menos) unos días, como 'YYYY-MM-DD'.
async function dia(desdeHoy: number): Promise<string> {
  return (await fila(`select (hoy_lima() + $1::int)::text as d`, [desdeHoy])).d;
}

describe('pagos', () => {
  test('registrar un pago guarda la fila y devuelve sus datos', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, -4);
    const r = await pagar(gymA.dueno, ana.clienteId);
    expect(r).toEqual({
      id: expect.any(String),
      cliente_id: ana.clienteId,
      nombre_cliente: 'Ana',
      monto: 70,
      fecha: await dia(0),
      vence_antes: await dia(-4),
      vence_despues: await dia(30),
      anulado: false,
    });
    expect(await venceDe(ana.clienteId)).toBe(await dia(30));

    await como(gymA.dueno);
    expect(
      await fila(
        `select id, gimnasio_id, cliente_id, monto::int as monto, anulado, hoja_pendiente, fila_hoja
         from pagos`,
      ),
    ).toEqual({
      id: r.id,
      gimnasio_id: gymA.gimnasioId,
      cliente_id: ana.clienteId,
      monto: 70,
      anulado: false,
      hoja_pendiente: true,
      fila_hoja: null,
    });
  });

  test('otro gym no ve el pago ni lo puede anular', async () => {
    const { admin, gymA, ana } = await escenario();
    const gymB = await crearGymConDueno(admin, 'Gym B', '922222222');
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await como(gymB.dueno);
    expect((await fila(`select count(*)::int as n from pagos`)).n).toBe(0);
    expect(
      (await db.query(`select * from pagos_entre(hoy_lima(), hoy_lima())`)).rows,
    ).toEqual([]);
    await expect(db.query(`select anular_pago($1)`, [id])).rejects.toThrow('sin_permiso');
  });

  test('anular devuelve el vencimiento de antes y marca el pago', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, -4);
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await db.query(`select anular_pago($1)`, [id]);
    expect(await venceDe(ana.clienteId)).toBe(await dia(-4));
    expect(await fila(`select anulado, hoja_pendiente from pagos`)).toEqual({
      anulado: true,
      hoja_pendiente: true,
    });
  });

  test('solo se anula el último pago no anulado del cliente', async () => {
    const { gymA, ana } = await escenario();
    const primero = await pagar(gymA.dueno, ana.clienteId);
    const segundo = await pagar(gymA.dueno, ana.clienteId);
    await expect(db.query(`select anular_pago($1)`, [primero.id])).rejects.toThrow(
      'pago_no_es_el_ultimo',
    );
    expect(await venceDe(ana.clienteId)).toBe(await dia(60));

    await como(gymA.dueno);
    await db.query(`select anular_pago($1)`, [segundo.id]);
    await expect(db.query(`select anular_pago($1)`, [segundo.id])).rejects.toThrow(
      'pago_no_es_el_ultimo',
    );
    // Anulado el segundo, el primero vuelve a ser el último.
    await db.query(`select anular_pago($1)`, [primero.id]);
    expect(await venceDe(ana.clienteId)).toBe(await dia(0));
  });

  test('dos pagos en la misma transacción no empatan: el último es el segundo', async () => {
    const { gymA, ana } = await escenario();
    await como(gymA.dueno);
    await db.exec('begin');
    await db.query(`select registrar_pago($1)`, [ana.clienteId]);
    await db.query(`select registrar_pago($1)`, [ana.clienteId]);
    await db.exec('commit');
    expect((await fila(`select count(distinct creado)::int as n from pagos`)).n).toBe(2);
  });

  test('anular dos veces el único pago falla', async () => {
    const { gymA, ana } = await escenario();
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await db.query(`select anular_pago($1)`, [id]);
    await expect(db.query(`select anular_pago($1)`, [id])).rejects.toThrow('pago_no_es_el_ultimo');
  });

  test('un pago que no existe no se puede anular', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    await expect(db.query(`select anular_pago(gen_random_uuid())`)).rejects.toThrow('sin_permiso');
  });

  test('el cliente y quien no tiene sesión no leen ni usan los pagos', async () => {
    const { gymA, ana } = await escenario();
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await como(ana.usuario);
    expect((await fila(`select count(*)::int as n from pagos`)).n).toBe(0);
    await expect(db.query(`select * from pagos_entre(hoy_lima(), hoy_lima())`)).rejects.toThrow(
      'sin_permiso',
    );
    await expect(db.query(`select anular_pago($1)`, [id])).rejects.toThrow('sin_permiso');

    await db.exec(`reset role; reset request.jwt.claim.sub; set role anon;`);
    await expect(db.query(`select * from pagos`)).rejects.toThrow('permission denied');
    for (const llamada of [
      `registrar_pago('${ana.clienteId}')`,
      `anular_pago('${id}')`,
      `pagos_entre(current_date, current_date)`,
    ]) {
      await expect(db.query(`select ${llamada}`)).rejects.toThrow('permission denied');
    }
  });

  test('nadie cambia los pagos a mano', async () => {
    const { admin, gymA, ana } = await escenario();
    await pagar(gymA.dueno, ana.clienteId);
    for (const usuario of [gymA.dueno, admin]) {
      await como(usuario);
      await expect(db.query(`update pagos set monto = 0`)).rejects.toThrow('permission denied');
      await expect(db.query(`delete from pagos`)).rejects.toThrow('permission denied');
      await expect(db.query(`insert into pagos default values`)).rejects.toThrow(
        'permission denied',
      );
    }
    // El super admin sí los ve.
    expect((await fila(`select count(*)::int as n from pagos`)).n).toBe(1);
  });

  test('pagos_entre: solo las fechas pedidas (incluidas), anulados también, el más nuevo primero', async () => {
    const { gymA, ana } = await escenario();
    const viejo = await pagar(gymA.dueno, ana.clienteId);
    const borrado = await pagar(gymA.dueno, ana.clienteId);
    await db.query(`select anular_pago($1)`, [borrado.id]);
    const nuevo = await pagar(gymA.dueno, ana.clienteId);
    await comoAdmin();
    await db.query(`update pagos set fecha = hoy_lima() - 40 where id = $1`, [viejo.id]);

    await como(gymA.dueno);
    const entre = async (desde: number, hasta: number) =>
      (
        await db.query<Record<string, any>>(
          `select id, nombre_cliente, anulado
           from pagos_entre(hoy_lima() + $1::int, hoy_lima() + $2::int)`,
          [desde, hasta],
        )
      ).rows;
    expect(await entre(0, 0)).toEqual([
      { id: nuevo.id, nombre_cliente: 'Ana', anulado: false },
      { id: borrado.id, nombre_cliente: 'Ana', anulado: true },
    ]);
    expect((await entre(-40, 0)).map((p) => p.id)).toEqual([nuevo.id, borrado.id, viejo.id]);
    expect((await entre(-40, -40)).map((p) => p.id)).toEqual([viejo.id]);
    expect(await entre(-39, -1)).toEqual([]);
  });

  test('fijar_vencimiento ya no existe', async () => {
    await comoAdmin();
    expect(
      (await fila(`select count(*)::int as n from pg_proc where proname = 'fijar_vencimiento'`)).n,
    ).toBe(0);
  });
});

describe('dar de baja', () => {
  test('el dueño da de baja a un cliente y este ya no marca entrada', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, 12);
    const qr = await codigoQr(gymA.gimnasioId);
    await como(gymA.dueno);
    await db.query(`select dar_de_baja($1)`, [ana.clienteId]);
    expect((await fila(`select activo from clientes where id = $1`, [ana.clienteId])).activo).toBe(
      false,
    );
    await como(ana.usuario);
    await expect(db.query(`select registrar_entrada($1)`, [qr])).rejects.toThrow('sin_permiso');
    expect((await fila(`select count(*)::int as n from asistencias`)).n).toBe(0);
  });

  test('un cliente nuevo empieza activo', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    expect((await fila(`select activo from clientes`)).activo).toBe(true);
  });

  test('solo el dueño de ese gym puede dar de baja', async () => {
    const { admin, ana } = await escenario();
    const gymB = await crearGymConDueno(admin, 'Gym B', '922222222');
    await como(gymB.dueno);
    await expect(db.query(`select dar_de_baja($1)`, [ana.clienteId])).rejects.toThrow('sin_permiso');
    await como(ana.usuario);
    await expect(db.query(`select dar_de_baja($1)`, [ana.clienteId])).rejects.toThrow('sin_permiso');
    await como(admin);
    await expect(db.query(`select dar_de_baja($1)`, [ana.clienteId])).rejects.toThrow('sin_permiso');
  });

  test('volver a invitar a alguien dado de baja (sin cuenta) lo reactiva con su misma ficha', async () => {
    const { gymA } = await escenario();
    await como(gymA.dueno);
    await db.query(`select invitar_cliente('Beto', '933333333')`);
    const { id } = await fila(`select id from clientes where celular = '933333333'`);
    await db.query(`select dar_de_baja($1)`, [id]);
    await db.query(`select invitar_cliente('Beto', '933333333')`);
    const { rows } = await db.query(`select id, activo from clientes where celular = '933333333'`);
    expect(rows).toEqual([{ id, activo: true }]);
  });
});

describe('cliente', () => {
  test('no puede cambiar su vencimiento y solo ve su propia fila', async () => {
    const { gymA, ana } = await escenario();
    await crearCliente(gymA.dueno, 'Carla', '944444444');
    await como(ana.usuario);
    await expect(db.query(`update clientes set vence = vence + 100`)).rejects.toThrow(
      'permission denied',
    );
    const { rows } = await db.query(`select id from clientes`);
    expect(rows).toEqual([{ id: ana.clienteId }]);
  });

  test('no puede leer el código QR ni la cuota de su gym', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    expect(await fila(`select nombre, mensualidad::int, activo from gimnasios`)).toEqual({
      nombre: 'Gym A',
      mensualidad: 70,
      activo: true,
    });
    await expect(db.query(`select codigo_qr from gimnasios`)).rejects.toThrow('permission denied');
    await expect(db.query(`select cuota_saas from gimnasios`)).rejects.toThrow('permission denied');
    await expect(db.query(`select * from gimnasios`)).rejects.toThrow('permission denied');
    await expect(db.query(`select codigo_qr_de_mi_gym()`)).rejects.toThrow('sin_permiso');
  });

  test('no puede anotarse asistencias directo en la tabla', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(
      db.query(`insert into asistencias (cliente_id, fecha) values ($1, hoy_lima())`, [ana.clienteId]),
    ).rejects.toThrow('permission denied');
    expect((await fila(`select count(*)::int as n from asistencias`)).n).toBe(0);
  });

  test('marca su entrada una sola vez al día', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, 12);
    const qr = await codigoQr(gymA.gimnasioId);
    await como(ana.usuario);
    const { r } = await fila(`select registrar_entrada($1) as r`, [qr]);
    expect(r).toEqual({
      ok: true,
      nombre: 'Ana',
      dias_restantes: 12,
      nueva: true,
      asistencias_mes: 1,
    });
    const segunda = await fila(`select registrar_entrada($1) as r`, [qr]);
    expect(segunda.r).toMatchObject({ ok: true, nueva: false, asistencias_mes: 1 });
    expect((await fila(`select count(*)::int as n from asistencias`)).n).toBe(1);
  });

  test('el día que vence todavía entra', async () => {
    const { gymA, ana } = await escenario();
    const qr = await codigoQr(gymA.gimnasioId);
    await como(ana.usuario);
    expect((await fila(`select registrar_entrada($1) as r`, [qr])).r).toMatchObject({
      ok: true,
      dias_restantes: 0,
    });
  });

  test('con la mensualidad vencida no suma', async () => {
    const { gymA, ana } = await escenario();
    await fijarVence(ana.clienteId, -4);
    const qr = await codigoQr(gymA.gimnasioId);
    await como(ana.usuario);
    const { r, vence } = await fila(
      `select registrar_entrada($1) as r, (hoy_lima() - 4)::text as vence`,
      [qr],
    );
    expect(r).toEqual({ ok: false, motivo: 'vencida', nombre: 'Ana', vence });
    expect((await fila(`select count(*)::int as n from asistencias`)).n).toBe(0);
  });

  test('el QR de otro gym o vacío no suma', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    expect((await fila(`select registrar_entrada('otro') as r`)).r).toEqual({
      ok: false,
      motivo: 'otro_gym',
    });
    expect((await fila(`select registrar_entrada('') as r`)).r).toEqual({
      ok: false,
      motivo: 'qr_invalido',
    });
    expect((await fila(`select count(*)::int as n from asistencias`)).n).toBe(0);
  });

  test('el dueño no puede marcar entradas ni el cliente cobrar', async () => {
    const { gymA, ana } = await escenario();
    await como(gymA.dueno);
    await expect(db.query(`select registrar_entrada('x')`)).rejects.toThrow('sin_permiso');
    await como(ana.usuario);
    await expect(db.query(`select registrar_pago($1)`, [ana.clienteId])).rejects.toThrow(
      'sin_permiso',
    );
  });

  test('elige una rutina solo con elegir_rutina', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await db.query(`select elegir_rutina('cal-ini')`);
    expect((await fila(`select rutina_id from clientes`)).rutina_id).toBe('cal-ini');
    await expect(db.query(`select elegir_rutina('no-existe')`)).rejects.toThrow('desconocido');
  });

  test('guarda su progreso con la fecha de hoy', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    const nuevo = await fila(
      `insert into progreso (cliente_id, ejercicio_id, peso_kg, reps)
       values ($1, 'sentadilla', 55, 8) returning peso_kg::float as peso, reps, fecha = hoy_lima() as hoy`,
      [ana.clienteId],
    );
    expect(nuevo).toEqual({ peso: 55, reps: 8, hoy: true });
    expect((await fila(`select count(*)::int as n from progreso`)).n).toBe(1);
  });

  test('cada registro guarda la hora para ordenar los del mismo día', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    for (const reps of [8, 6]) {
      await db.query(
        `insert into progreso (cliente_id, ejercicio_id, peso_kg, reps) values ($1, 'press', 30, $2)`,
        [ana.clienteId, reps],
      );
    }
    const primero = await fila(`select reps from progreso order by fecha desc, creado_en desc limit 1`);
    expect(primero.reps).toBe(6);
  });

  test.each([
    ['peso negativo', `'sentadilla', -1, 8`],
    ['cero repeticiones', `'sentadilla', 50, 0`],
    ['peso NaN', `'sentadilla', 'NaN', 8`],
    ['ejercicio desconocido', `'no-existe', 50, 8`],
  ])('rechaza progreso con %s', async (_caso, valores) => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(
      db.query(
        `insert into progreso (cliente_id, ejercicio_id, peso_kg, reps) values ($1, ${valores})`,
        [ana.clienteId],
      ),
    ).rejects.toThrow();
  });

  test('no puede guardar progreso a nombre de otro cliente', async () => {
    const { gymA, ana } = await escenario();
    const carla = await crearCliente(gymA.dueno, 'Carla', '944444444');
    await como(ana.usuario);
    await expect(
      db.query(
        `insert into progreso (cliente_id, ejercicio_id, peso_kg, reps) values ($1, 'press', 30, 10)`,
        [carla.clienteId],
      ),
    ).rejects.toThrow();
    await como(carla.usuario);
    expect((await fila(`select count(*)::int as n from progreso`)).n).toBe(0);
  });
});

describe('perfiles', () => {
  test('nadie se crea ni se cambia a sí mismo como super admin', async () => {
    const { ana } = await escenario();
    const extrano = await crearUsuario('955555555');
    await como(extrano);
    await expect(
      db.query(`insert into perfiles (id, rol, nombre) values ($1, 'superadmin', 'Yo')`, [extrano]),
    ).rejects.toThrow('permission denied');
    await como(ana.usuario);
    await expect(
      db.query(`update perfiles set rol = 'superadmin' where id = $1`, [ana.usuario]),
    ).rejects.toThrow('permission denied');
    expect((await fila(`select rol from mi_perfil()`)).rol).toBe('cliente');
  });
});

describe('ayudas internas', () => {
  test('la app no puede llamarlas directamente (por ejemplo, para saber si un celular tiene cuenta)', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(db.query(`select revisar_celular_libre('987654321')`)).rejects.toThrow(
      'permission denied',
    );
    await expect(db.query(`select generar_codigo_invitacion()`)).rejects.toThrow(
      'permission denied',
    );
    await expect(db.query(`select dias_mensualidad()`)).rejects.toThrow('permission denied');
  });

  test('con sesión no se puede vaciar una tabla con truncate (saltaría las reglas)', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(db.query(`truncate asistencias`)).rejects.toThrow('permission denied');
  });

  test('las funciones de seguridad fijan search_path con pg_temp al final', async () => {
    await comoAdmin();
    const { rows } = await db.query<{ proname: string }>(
      `select proname from pg_proc
       where pronamespace = 'public'::regnamespace and prosecdef
         and not ('search_path=public, pg_temp' = any (coalesce(proconfig, '{}')))`,
    );
    expect(rows).toEqual([]);
  });
});

describe('permisos de las tablas', () => {
  test('el dueño no crea, borra ni cambia a mano lo que no le toca', async () => {
    const { gymA, ana } = await escenario();
    await como(gymA.dueno);
    await expect(
      db.query(`insert into clientes (gimnasio_id, nombre, celular) values ($1, 'X', '955555555')`, [
        gymA.gimnasioId,
      ]),
    ).rejects.toThrow('permission denied');
    await expect(db.query(`delete from clientes`)).rejects.toThrow('permission denied');
    await expect(db.query(`update clientes set nombre = 'Otro'`)).rejects.toThrow(
      'permission denied',
    );
    await expect(
      db.query(`update clientes set gimnasio_id = gimnasio_id`),
    ).rejects.toThrow('permission denied');
    await expect(
      db.query(
        `insert into invitaciones (codigo, celular, rol, gimnasio_id) values ('ZZZZZZ', '955555555', 'cliente', $1)`,
        [gymA.gimnasioId],
      ),
    ).rejects.toThrow('permission denied');
    // El vencimiento y "activo" solo cambian con las funciones, para que quede rastro.
    for (const cambio of [`vence = vence + 30`, `activo = false`]) {
      await expect(
        db.query(`update clientes set ${cambio} where id = $1`, [ana.clienteId]),
      ).rejects.toThrow('permission denied');
    }
    // Lo que sí puede: cobrar y dar de baja.
    await db.query(`select registrar_pago($1)`, [ana.clienteId]);
    await db.query(`select dar_de_baja($1)`, [ana.clienteId]);
    expect(await fila(`select activo from clientes`)).toEqual({ activo: false });
  });

  test('el cliente no cambia ni borra su progreso ni sus asistencias', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(db.query(`update progreso set reps = 1`)).rejects.toThrow('permission denied');
    await expect(db.query(`delete from progreso`)).rejects.toThrow('permission denied');
    await expect(db.query(`delete from asistencias`)).rejects.toThrow('permission denied');
    await expect(db.query(`update clientes set rutina_id = 'cal-ini'`)).rejects.toThrow(
      'permission denied',
    );
  });

  test('el super admin cambia pago, estado y equipo del gym, pero no su código QR', async () => {
    const { admin } = await escenario();
    await como(admin);
    await expect(db.query(`update gimnasios set codigo_qr = 'x'`)).rejects.toThrow(
      'permission denied',
    );
    await expect(db.query(`delete from gimnasios`)).rejects.toThrow('permission denied');
  });
});

describe('sin sesión (anon)', () => {
  test('no puede leer tablas ni llamar funciones', async () => {
    await escenario();
    await db.exec(`reset role; reset request.jwt.claim.sub; set role anon;`);
    await expect(db.query(`select count(*) from clientes`)).rejects.toThrow('permission denied');
    await expect(db.query(`select count(*) from ejercicios`)).rejects.toThrow('permission denied');
    await expect(db.query(`select registrar_entrada('x')`)).rejects.toThrow('permission denied');
    await expect(db.query(`select crear_gimnasio('X', 70, 180, '944444444')`)).rejects.toThrow(
      'permission denied',
    );
    await expect(db.query(`select mi_perfil()`)).rejects.toThrow('permission denied');
  });
});

describe('gym suspendido', () => {
  test('el cliente no marca entrada ni ve el catálogo; el dueño no cobra', async () => {
    const { admin, gymA, ana } = await escenario();
    const qr = await codigoQr(gymA.gimnasioId);
    await como(admin);
    expect((await db.query(`update gimnasios set activo = false`)).affectedRows).toBe(1);

    await como(ana.usuario);
    await expect(db.query(`select registrar_entrada($1)`, [qr])).rejects.toThrow('suspendido');
    await expect(db.query(`select elegir_rutina('cal-ini')`)).rejects.toThrow('suspendido');
    expect((await fila(`select count(*)::int as n from ejercicios`)).n).toBe(0);
    expect((await fila(`select count(*)::int as n from clientes`)).n).toBe(0);
    // Su gym sí lo ve, para que la app muestre la pantalla de suspendido.
    expect((await fila(`select activo from gimnasios`)).activo).toBe(false);

    await como(gymA.dueno);
    await expect(db.query(`select registrar_pago($1)`, [ana.clienteId])).rejects.toThrow(
      'suspendido',
    );
    await expect(db.query(`select anular_pago(gen_random_uuid())`)).rejects.toThrow('suspendido');
    await expect(db.query(`select * from pagos_entre(hoy_lima(), hoy_lima())`)).rejects.toThrow(
      'suspendido',
    );
    await expect(db.query(`select invitar_cliente('X', '955555555')`)).rejects.toThrow('suspendido');
    expect((await fila(`select count(*)::int as n from rutinas`)).n).toBe(0);

    await como(admin);
    expect((await fila(`select count(*)::int as n from rutinas`)).n).toBe(4);
  });
});

describe('código QR de los gyms nuevos', () => {
  test('es corto, distinto cada vez y sin letras que se confunden', async () => {
    const { rows } = await db.query<{ codigo_qr: string }>(
      `insert into gimnasios (nombre, mensualidad, cuota_saas)
       select 'Gym ' || n, 70, 180 from generate_series(1, 50) n returning codigo_qr`,
    );
    const codigos = rows.map((g) => g.codigo_qr);
    codigos.forEach((codigo) => expect(codigo).toMatch(CODIGO_QR));
    expect(new Set(codigos).size).toBe(50);
  });

  test('nadie de la API puede llamar a nuevo_codigo_qr()', async () => {
    const { ana } = await escenario();
    await como(ana.usuario);
    await expect(db.query(`select nuevo_codigo_qr()`)).rejects.toThrow('permission denied');
    await db.exec(`reset role; set role anon;`);
    await expect(db.query(`select nuevo_codigo_qr()`)).rejects.toThrow('permission denied');
  });
});

describe('super admin', () => {
  test('ve todos los gyms (con código QR y cuota) ordenados por nombre', async () => {
    const { admin } = await escenario();
    await crearGymConDueno(admin, 'Atlas', '922222222');
    await como(admin);
    const { rows } = await db.query<{ nombre: string; cuota_saas: string; codigo_qr: string }>(
      `select nombre, cuota_saas::int as cuota_saas, codigo_qr from listar_gimnasios()`,
    );
    expect(rows.map((g) => g.nombre)).toEqual(['Atlas', 'Gym A']);
    expect(rows[0].cuota_saas).toBe(180);
    expect(rows[0].codigo_qr).toMatch(CODIGO_QR);
  });

  test('puede marcar un gym como pagado este mes (mes de Lima) y quitarlo', async () => {
    const { admin, gymA } = await escenario();
    await como(admin);
    const mes = (await fila(`select to_char(now() at time zone 'America/Lima', 'YYYY-MM') as m`)).m;
    const r = await db.query(`update gimnasios set pagado_mes_de = $2 where id = $1`, [
      gymA.gimnasioId,
      mes,
    ]);
    expect(r.affectedRows).toBe(1);
    expect(await fila(`select pagado_mes_de, pagado_mes from listar_gimnasios()`)).toEqual({
      pagado_mes_de: mes,
      pagado_mes: true,
    });
    await db.query(`update gimnasios set pagado_mes_de = null`);
    expect((await fila(`select pagado_mes from listar_gimnasios()`)).pagado_mes).toBe(false);
  });

  test('un gym que pagó el mes pasado sale como que debe', async () => {
    const { admin } = await escenario();
    await como(admin);
    await db.query(
      `update gimnasios set pagado_mes_de = to_char(date_trunc('month', hoy_lima())::date - 1, 'YYYY-MM')`,
    );
    expect((await fila(`select pagado_mes from listar_gimnasios()`)).pagado_mes).toBe(false);
  });

  test('puede suspender y cambiar el equipo de un gym', async () => {
    const { admin } = await escenario();
    await como(admin);
    const r = await db.query(`update gimnasios set activo = false, equipo = '{barra}'`);
    expect(r.affectedRows).toBe(1);
    expect(await fila(`select activo, equipo from listar_gimnasios()`)).toEqual({
      activo: false,
      equipo: ['barra'],
    });
  });
});

describe('videos', () => {
  const poner = (ejercicio: string, gym: string | null, url: string) =>
    db.query(`select poner_video($1, $2, $3)`, [ejercicio, gym, url]);
  const videosVisibles = async () =>
    (await db.query<{ url: string }>(`select url from videos_gym order by url`)).rows.map((r) => r.url);
  const subir = (bucket: string) =>
    db.query(`insert into storage.objects (bucket_id, name) values ($1, 'comun/x.mp4')`, [bucket]);

  test('el super admin pone el video común y el de un gym (y los cambia)', async () => {
    const { admin, gymA } = await escenario();
    await como(admin);
    await poner('sentadilla', null, 'comun');
    await poner('sentadilla', gymA.gimnasioId, 'viejo');
    await poner('sentadilla', gymA.gimnasioId, 'del-gym');
    expect(await fila(`select video_url from ejercicios where id = 'sentadilla'`)).toEqual({
      video_url: 'comun',
    });
    expect(await videosVisibles()).toEqual(['del-gym']);
  });

  test('ejercicio o gym que no existen, o sin dirección', async () => {
    const { admin } = await escenario();
    await como(admin);
    await expect(poner('no-existe', null, 'u')).rejects.toThrow('ejercicio_desconocido');
    await expect(poner('sentadilla', '00000000-0000-0000-0000-000000000000', 'u')).rejects.toThrow(
      'sin_permiso',
    );
    await expect(poner('sentadilla', null, ' ')).rejects.toThrow('video_invalido');
  });

  test('ni el dueño, ni el cliente, ni alguien sin sesión pueden poner videos', async () => {
    const { gymA, ana } = await escenario();
    for (const usuario of [gymA.dueno, ana.usuario]) {
      await como(usuario);
      await expect(poner('sentadilla', null, 'u')).rejects.toThrow('sin_permiso');
      await expect(poner('sentadilla', gymA.gimnasioId, 'u')).rejects.toThrow('sin_permiso');
      await expect(
        db.query(`insert into videos_gym values ($1, 'sentadilla', 'u')`, [gymA.gimnasioId]),
      ).rejects.toThrow('permission denied');
    }
    await db.exec(`reset role; set role anon;`);
    await expect(poner('sentadilla', null, 'u')).rejects.toThrow('permission denied');
    await expect(videosVisibles()).rejects.toThrow('permission denied');
  });

  test('cada quien ve solo los videos de su gym; suspendido, ninguno', async () => {
    const { admin, gymA, ana } = await escenario();
    const gymB = await crearGymConDueno(admin, 'Gym B', '933333333');
    await como(admin);
    await poner('sentadilla', gymA.gimnasioId, 'de-a');
    await poner('sentadilla', gymB.gimnasioId, 'de-b');
    expect(await videosVisibles()).toEqual(['de-a', 'de-b']);
    await como(ana.usuario);
    expect(await videosVisibles()).toEqual(['de-a']);
    await como(gymB.dueno);
    expect(await videosVisibles()).toEqual(['de-b']);
    await comoAdmin();
    await db.query(`update gimnasios set activo = false where id = $1`, [gymA.gimnasioId]);
    await como(ana.usuario);
    expect(await videosVisibles()).toEqual([]);
  });

  test('el bucket "videos" es público, hasta 50 MB y solo video', async () => {
    await comoAdmin();
    expect(await fila(`select * from storage.buckets`)).toEqual({
      id: 'videos',
      name: 'videos',
      public: true,
      file_size_limit: 52428800,
      allowed_mime_types: ['video/mp4', 'video/webm', 'video/quicktime'],
    });
  });

  test('solo el super admin sube archivos, y solo al bucket "videos"', async () => {
    const { admin, gymA, ana } = await escenario();
    await comoAdmin();
    await db.query(`insert into storage.buckets (id, name) values ('otro', 'otro')`);
    for (const usuario of [gymA.dueno, ana.usuario]) {
      await como(usuario);
      await expect(subir('videos')).rejects.toThrow('row-level security');
    }
    await como(admin);
    await subir('videos');
    await expect(subir('otro')).rejects.toThrow('row-level security');
    await como(ana.usuario);
    expect((await db.query(`delete from storage.objects`)).affectedRows).toBe(0);
    await como(admin);
    expect((await db.query(`delete from storage.objects`)).affectedRows).toBe(1);
  });
});

describe('hoja de Google', () => {
  const HOJA = 'https://docs.google.com/spreadsheets/d/1AbC-d_E2/edit';

  // La Edge Function entra con la service role (sin reglas por fila).
  async function comoServicio() {
    await db.exec(`reset role; reset request.jwt.claim.sub; set role service_role;`);
  }
  const tomar = async (gimnasioId: string) =>
    (
      await db.query<Record<string, any>>(
        `select id, fila_hoja, fecha::text as fecha, nombre_cliente, monto::int as monto,
                vence_despues::text as vence_despues, anulado
         from tomar_pagos_para_hoja($1)`,
        [gimnasioId],
      )
    ).rows;
  const terminar = (pago: string, filaHoja: number, anulado: boolean) =>
    db.query(`select terminar_pago_hoja($1, $2, $3)`, [pago, filaHoja, anulado]);
  const estado = async (pago: string) => {
    await comoAdmin();
    return fila(
      `select hoja_pendiente, fila_hoja, hoja_tomado is not null as tomado from pagos where id = $1`,
      [pago],
    );
  };

  test('el super admin pone y quita la dirección; sale en listar_gimnasios', async () => {
    const { admin } = await escenario();
    await como(admin);
    expect((await db.query(`update gimnasios set hoja_url = $1`, [HOJA])).affectedRows).toBe(1);
    expect((await fila(`select hoja_url from listar_gimnasios()`)).hoja_url).toBe(HOJA);
    await db.query(`update gimnasios set hoja_url = null`);
    expect((await fila(`select hoja_url from listar_gimnasios()`)).hoja_url).toBeNull();
  });

  test('una dirección que no es de Google Sheets no se guarda', async () => {
    const { admin } = await escenario();
    await como(admin);
    for (const malo of ['hola', 'https://docs.google.com/document/d/abc', '']) {
      await expect(db.query(`update gimnasios set hoja_url = $1`, [malo])).rejects.toThrow(
        'hoja_url_de_google',
      );
    }
  });

  test('el dueño ve la dirección de su hoja con hoja_de_mi_gym() pero no la puede cambiar', async () => {
    const { admin, gymA } = await escenario();
    await como(admin);
    await db.query(`update gimnasios set hoja_url = $1`, [HOJA]);
    await como(gymA.dueno);
    expect(await fila(`select hoja_de_mi_gym() as h`)).toEqual({ h: HOJA });
    await expect(db.query(`select hoja_url from gimnasios`)).rejects.toThrow('permission denied');
    const r = await db.query(`update gimnasios set hoja_url = $1`, [
      'https://docs.google.com/spreadsheets/d/otra',
    ]);
    expect(r.affectedRows).toBe(0);
    await comoAdmin();
    expect(await fila(`select hoja_url from gimnasios`)).toEqual({ hoja_url: HOJA });
  });

  test('el cliente no ve la dirección de la hoja', async () => {
    const { admin, ana } = await escenario();
    await como(admin);
    await db.query(`update gimnasios set hoja_url = $1`, [HOJA]);
    await como(ana.usuario);
    await expect(db.query(`select hoja_url from gimnasios`)).rejects.toThrow('permission denied');
    await expect(db.query(`select hoja_de_mi_gym()`)).rejects.toThrow('sin_permiso');
  });

  test('al cambiar la hoja del gym, sus pagos quedan pendientes y sin fila', async () => {
    const { admin, gymA, ana } = await escenario();
    const gymB = await crearGymConDueno(admin, 'Gym B', '922222222');
    const otro = await crearCliente(gymB.dueno, 'Otro', '914444444');
    await como(admin);
    await db.query(`update gimnasios set hoja_url = $1`, [HOJA]);
    const copiado = await pagar(gymA.dueno, ana.clienteId);
    const enCurso = await pagar(gymA.dueno, ana.clienteId);
    const ajeno = await pagar(gymB.dueno, otro.clienteId);
    await comoAdmin();
    await db.query(`update pagos set hoja_pendiente = false, fila_hoja = 7 where id <> $1`, [
      enCurso.id,
    ]);
    await db.query(`update pagos set hoja_tomado = clock_timestamp() where id = $1`, [enCurso.id]);
    const cambiar = async (url: string | null) => {
      await como(admin);
      await db.query(`update gimnasios set hoja_url = $1 where id = $2`, [url, gymA.gimnasioId]);
    };

    // Guardar la misma dirección no toca nada.
    await cambiar(HOJA);
    expect(await estado(copiado.id)).toEqual({ hoja_pendiente: false, fila_hoja: 7, tomado: false });

    await cambiar('https://docs.google.com/spreadsheets/d/otra');
    const sinCopiar = { hoja_pendiente: true, fila_hoja: null, tomado: false };
    expect(await estado(copiado.id)).toEqual(sinCopiar);
    expect(await estado(enCurso.id)).toEqual(sinCopiar);
    expect(await estado(ajeno.id)).toEqual({ hoja_pendiente: false, fila_hoja: 7, tomado: false });

    // La copia que estaba en curso termina tarde: su fila era de la hoja anterior.
    await comoServicio();
    await terminar(enCurso.id, 9, false);
    expect(await estado(enCurso.id)).toEqual(sinCopiar);
  });

  test('anular un pago ya copiado lo deja pendiente otra vez, con su misma fila', async () => {
    const { gymA, ana } = await escenario();
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await comoAdmin();
    await db.query(`update pagos set hoja_pendiente = false, fila_hoja = 7`);
    await como(gymA.dueno);
    await db.query(`select anular_pago($1)`, [id]);
    expect(await estado(id)).toEqual({ hoja_pendiente: true, fila_hoja: 7, tomado: false });
  });

  test('tomar_pagos_para_hoja: los pendientes de ese gym, el más viejo primero, sin celular', async () => {
    const { admin, gymA, ana } = await escenario();
    const beto = await crearCliente(gymA.dueno, 'Beto', '913333333');
    const gymB = await crearGymConDueno(admin, 'Gym B', '922222222');
    const otro = await crearCliente(gymB.dueno, 'Otro', '914444444');
    const p1 = await pagar(gymA.dueno, ana.clienteId);
    const p2 = await pagar(gymA.dueno, beto.clienteId);
    await pagar(gymB.dueno, otro.clienteId);
    const yaCopiado = await pagar(gymA.dueno, ana.clienteId);
    await comoAdmin();
    await db.query(`update pagos set hoja_pendiente = false where id = $1`, [yaCopiado.id]);

    await comoServicio();
    expect(await tomar(gymA.gimnasioId)).toEqual([
      {
        id: p1.id,
        fila_hoja: null,
        fecha: p1.fecha,
        nombre_cliente: 'Ana',
        monto: 70,
        vence_despues: p1.vence_despues,
        anulado: false,
      },
      expect.objectContaining({ id: p2.id, nombre_cliente: 'Beto' }),
    ]);
    // Ya están tomados: otra llamada al mismo tiempo no los copia otra vez.
    expect(await tomar(gymA.gimnasioId)).toEqual([]);
    expect(await estado(p1.id)).toEqual({ hoja_pendiente: true, fila_hoja: null, tomado: true });

    // Si la copia se cortó, a los 2 minutos se pueden tomar de nuevo.
    await db.query(`update pagos set hoja_tomado = clock_timestamp() - interval '3 minutes'`);
    await comoServicio();
    expect((await tomar(gymA.gimnasioId)).map((p) => p.id)).toEqual([p1.id, p2.id]);
  });

  test('terminar_pago_hoja guarda la fila; si lo anularon mientras, sigue pendiente', async () => {
    const { gymA, ana } = await escenario();
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    await comoServicio();
    await tomar(gymA.gimnasioId);
    await terminar(id, 7, false);
    expect(await estado(id)).toEqual({ hoja_pendiente: false, fila_hoja: 7, tomado: false });

    await como(gymA.dueno);
    await db.query(`select anular_pago($1)`, [id]);
    await comoServicio();
    expect(await tomar(gymA.gimnasioId)).toEqual([
      expect.objectContaining({ id, fila_hoja: 7, anulado: true }),
    ]);
    // Se copió como "Pagado" justo antes de anularlo: queda pendiente.
    await terminar(id, 7, false);
    expect(await estado(id)).toEqual({ hoja_pendiente: true, fila_hoja: 7, tomado: false });
    // La misma tanda de copia lo vuelve a tomar y corrige la fila.
    await comoServicio();
    expect((await tomar(gymA.gimnasioId)).map((p) => p.id)).toEqual([id]);
  });

  test('tomar_pagos_para_hoja toma 20 como máximo, los más viejos primero', async () => {
    const { gymA, ana } = await escenario();
    const primero = await pagar(gymA.dueno, ana.clienteId);
    // 24 pagos más, cada uno un poco después del anterior.
    await comoAdmin();
    await db.query(
      `insert into pagos (gimnasio_id, cliente_id, monto, fecha, vence_antes, vence_despues, creado)
       select gimnasio_id, cliente_id, monto, fecha, vence_antes, vence_despues,
              creado + n * interval '1 second'
       from pagos, generate_series(1, 24) n`,
    );
    await comoServicio();
    const lote1 = await tomar(gymA.gimnasioId);
    expect(lote1).toHaveLength(20);
    expect(lote1[0].id).toBe(primero.id);
    expect((await tomar(gymA.gimnasioId)).length).toBe(5);
    expect(await tomar(gymA.gimnasioId)).toEqual([]);
  });

  test('soltar_pagos_hoja deja tomar de nuevo los pagos que no se copiaron', async () => {
    const { gymA, ana } = await escenario();
    const p1 = await pagar(gymA.dueno, ana.clienteId);
    const p2 = await pagar(gymA.dueno, ana.clienteId);
    await comoServicio();
    await tomar(gymA.gimnasioId);
    await terminar(p1.id, 2, false);
    // Google falló con p2: se suelta y el próximo aviso lo toma sin esperar.
    await comoServicio();
    await db.query(`select soltar_pagos_hoja($1)`, [[p2.id]]);
    expect(await estado(p2.id)).toEqual({ hoja_pendiente: true, fila_hoja: null, tomado: false });
    expect(await estado(p1.id)).toEqual({ hoja_pendiente: false, fila_hoja: 2, tomado: false });
    await comoServicio();
    expect((await tomar(gymA.gimnasioId)).map((p) => p.id)).toEqual([p2.id]);
  });

  test('con sesión de la app nadie toma, termina ni suelta pagos de la hoja', async () => {
    const { admin, gymA, ana } = await escenario();
    const { id } = await pagar(gymA.dueno, ana.clienteId);
    for (const usuario of [admin, gymA.dueno, ana.usuario]) {
      await como(usuario);
      await expect(tomar(gymA.gimnasioId)).rejects.toThrow('permission denied');
      await expect(terminar(id, 1, false)).rejects.toThrow('permission denied');
      await expect(db.query(`select soltar_pagos_hoja($1)`, [[id]])).rejects.toThrow(
        'permission denied',
      );
    }
  });
});
