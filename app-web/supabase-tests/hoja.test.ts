/**
 * Pruebas de la copia de pagos en Google Sheets: la parte pura de la Edge
 * Function (supabase/functions/hoja-pagos/fila.ts), sin internet.
 *
 * @jest-environment node
 */
/// <reference types="node" />

import { generateKeyPairSync, createVerify } from 'node:crypto';

import * as app from '../src/dominio/hoja';
import {
  ENCABEZADO,
  LOTE,
  RANGO_PAGOS,
  TIEMPO_MAXIMO_MS,
  copiarEnLotes,
  crearJwt,
  debeCopiar,
  fechaDeHoja,
  filaDePago,
  filaDeRango,
  idDeHoja,
  rangoDeFila,
  secretoCorrecto,
  urlAgregar,
  urlCambiar,
} from '../../supabase/functions/hoja-pagos/fila';

const PAGO = {
  fecha: '2026-12-22',
  nombreCliente: 'Camila Rojas',
  monto: 70,
  venceDespues: '2027-01-21',
  anulado: false,
};

const ID = '1AbC-d_E2fGh3';

describe('filaDePago', () => {
  test('un pago: fecha, cliente, monto, vence y "Pagado"', () => {
    expect(filaDePago(PAGO)).toEqual(['22/12/2026', 'Camila Rojas', 70, '21/01/2027', 'Pagado']);
  });

  test('un pago anulado: sin vence y "Anulado"', () => {
    expect(filaDePago({ ...PAGO, anulado: true })).toEqual([
      '22/12/2026',
      'Camila Rojas',
      70,
      '',
      'Anulado',
    ]);
  });

  test('el monto que llega como texto sale como número', () => {
    expect(filaDePago({ ...PAGO, monto: '75.5' as unknown as number })[2]).toBe(75.5);
  });

  test('un nombre que empieza como fórmula queda como texto', () => {
    for (const nombre of ['=IMPORTXML("x")', '+51', '-a', '@b']) {
      expect(filaDePago({ ...PAGO, nombreCliente: nombre })[1]).toBe(`'${nombre}`);
    }
  });

  test('el encabezado es el de la hoja', () => {
    expect(ENCABEZADO).toEqual(['Fecha', 'Cliente', 'Monto (S/)', 'Vence', 'Estado']);
  });
});

describe('fechaDeHoja', () => {
  test('pasa de AAAA-MM-DD a dd/mm/aaaa', () => {
    expect(fechaDeHoja('2026-01-05')).toBe('05/01/2026');
    expect(fechaDeHoja('2027-12-31')).toBe('31/12/2027');
  });
});

describe('idDeHoja', () => {
  const casos: [string, string | null][] = [
    [`https://docs.google.com/spreadsheets/d/${ID}/edit`, ID],
    [`https://docs.google.com/spreadsheets/d/${ID}/edit?gid=0#gid=0`, ID],
    [`https://docs.google.com/spreadsheets/d/${ID}?gid=12`, ID],
    [`  https://docs.google.com/spreadsheets/d/${ID}  `, ID],
    ['hola', null],
    ['', null],
    ['https://docs.google.com/document/d/abc/edit', null],
    ['http://docs.google.com/spreadsheets/d/abc/edit', null],
    ['https://docs.google.com.malo.com/spreadsheets/d/abc', null],
    ['https://docs.google.com/spreadsheets/d/', null],
  ];

  test.each(casos)('%j → %j', (url, id) => {
    expect(idDeHoja(url)).toBe(id);
  });

  // La app tiene su propia copia (src/dominio/hoja.ts): deben decir lo mismo.
  test.each(casos)('la copia de la app dice lo mismo con %j', (url, id) => {
    expect(app.idDeHoja(url)).toBe(id);
  });
});

describe('filas y rangos', () => {
  test('filaDeRango saca el número de fila', () => {
    expect(filaDeRango('Pagos!A7:E7')).toBe(7);
    expect(filaDeRango("'Pagos'!A120:E120")).toBe(120);
    expect(filaDeRango('Pagos')).toBeNull();
    expect(filaDeRango('')).toBeNull();
  });

  test('rangoDeFila arma el rango de una fila', () => {
    expect(rangoDeFila(7)).toBe('Pagos!A7:E7');
    expect(RANGO_PAGOS).toBe('Pagos!A:E');
  });

  test('direcciones de la API de Google Sheets', () => {
    expect(urlAgregar(ID)).toBe(
      `https://sheets.googleapis.com/v4/spreadsheets/${ID}/values/Pagos!A%3AE:append` +
        '?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS',
    );
    expect(urlCambiar(ID, 7)).toBe(
      `https://sheets.googleapis.com/v4/spreadsheets/${ID}/values/Pagos!A7%3AE7` +
        '?valueInputOption=USER_ENTERED',
    );
  });
});

describe('crearJwt', () => {
  test('firma con RS256 la clave de la cuenta de servicio', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const cuenta = {
      client_email: 'hoja@proyecto.iam.gserviceaccount.com',
      private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    };
    const jwt = await crearJwt(cuenta, 1_000_000);
    const [cabecera, cuerpo, firma] = jwt.split('.');

    const leer = (parte: string) => JSON.parse(Buffer.from(parte, 'base64url').toString());
    expect(leer(cabecera)).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(leer(cuerpo)).toEqual({
      iss: 'hoja@proyecto.iam.gserviceaccount.com',
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_000_000,
      exp: 1_003_600,
    });
    const verificar = createVerify('RSA-SHA256').update(`${cabecera}.${cuerpo}`);
    expect(verificar.verify(publicKey, Buffer.from(firma, 'base64url'))).toBe(true);
  });
});

describe('debeCopiar (qué avisos del webhook se atienden)', () => {
  const pago = { gimnasio_id: 'g', anulado: false, hoja_pendiente: true };

  test('un pago nuevo o uno que se acaba de anular', () => {
    expect(debeCopiar({ type: 'INSERT', record: pago })).toBe(true);
    expect(
      debeCopiar({ type: 'UPDATE', record: { ...pago, anulado: true }, old_record: pago }),
    ).toBe(true);
  });

  test('no los cambios que hace la propia función (fila, pendiente), ni otros', () => {
    const copiado = { ...pago, hoja_pendiente: false };
    expect(debeCopiar({ type: 'UPDATE', record: copiado, old_record: pago })).toBe(false);
    expect(debeCopiar({ type: 'DELETE', record: null, old_record: pago })).toBe(false);
    expect(debeCopiar({})).toBe(false);
    expect(debeCopiar(null)).toBe(false);
  });
});

describe('secretoCorrecto (cabecera x-secreto-hoja)', () => {
  test('solo el mismo secreto entra', async () => {
    expect(await secretoCorrecto('s3cr3to-largo', 's3cr3to-largo')).toBe(true);
    expect(await secretoCorrecto('s3cr3to-largX', 's3cr3to-largo')).toBe(false);
    expect(await secretoCorrecto('s3cr3to', 's3cr3to-largo')).toBe(false);
    expect(await secretoCorrecto('', 's3cr3to-largo')).toBe(false);
    expect(await secretoCorrecto(null, 's3cr3to-largo')).toBe(false);
  });

  test('sin secreto puesto en Supabase, nadie entra', async () => {
    expect(await secretoCorrecto('', '')).toBe(false);
    expect(await secretoCorrecto('', undefined)).toBe(false);
    expect(await secretoCorrecto(null, null)).toBe(false);
  });
});

describe('copiarEnLotes', () => {
  type P = { id: string };
  const pagos = (desde: number, cuantos: number): P[] =>
    Array.from({ length: cuantos }, (_, i) => ({ id: `p${desde + i}` }));

  // Pasos falsos: "lotes" es lo que devuelve cada llamada a tomar().
  function pasos(lotes: P[][], fallaEn?: string) {
    const copiados: string[] = [];
    const soltados: string[][] = [];
    let reloj = 0;
    return {
      copiados,
      soltados,
      avanzar: (ms: number) => (reloj += ms),
      pasos: {
        tomar: jest.fn(async () => lotes.shift() ?? []),
        copiar: async (p: P) => {
          if (p.id === fallaEn) throw new Error('Google respondió 429');
          copiados.push(p.id);
        },
        soltar: async (ids: string[]) => {
          soltados.push(ids);
        },
        ahora: () => reloj,
      },
    };
  }

  test('el lote es de 20, igual que en SQL', () => {
    expect(LOTE).toBe(20);
  });

  test('copia lote tras lote, en orden, hasta que no queda ninguno', async () => {
    const f = pasos([pagos(1, 20), pagos(21, 3)]);
    expect(await copiarEnLotes(f.pasos)).toBe(23);
    expect(f.copiados).toEqual(pagos(1, 23).map((p) => p.id));
    expect(f.pasos.tomar).toHaveBeenCalledTimes(3);
    expect(f.soltados).toEqual([]);
  });

  test('si Google falla, suelta ese pago y los que faltaban del lote', async () => {
    const f = pasos([pagos(1, 5), pagos(6, 5)], 'p3');
    await expect(copiarEnLotes(f.pasos)).rejects.toThrow('Google respondió 429');
    expect(f.copiados).toEqual(['p1', 'p2']);
    expect(f.soltados).toEqual([['p3', 'p4', 'p5']]);
    expect(f.pasos.tomar).toHaveBeenCalledTimes(1);
  });

  test('si soltar también falla, igual avisa el error de Google', async () => {
    const f = pasos([pagos(1, 2)], 'p1');
    f.pasos.soltar = async () => {
      throw new Error('sin base de datos');
    };
    await expect(copiarEnLotes(f.pasos)).rejects.toThrow('Google respondió 429');
  });

  test('pasado el tiempo máximo no pide otro lote', async () => {
    const f = pasos([pagos(1, 20), pagos(21, 20)]);
    const copiar = f.pasos.copiar;
    f.pasos.copiar = async (p: P) => {
      await copiar(p);
      f.avanzar(TIEMPO_MAXIMO_MS / 20); // el primer lote gasta todo el minuto
    };
    expect(await copiarEnLotes(f.pasos)).toBe(20);
    expect(f.pasos.tomar).toHaveBeenCalledTimes(1);
  });
});
