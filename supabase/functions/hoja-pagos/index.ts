// Edge Function "hoja-pagos" (Deno): copia los pagos de un gym en su hoja de
// Google Sheets. La llama un Database Webhook de la tabla "pagos" (INSERT y
// UPDATE). Cómo instalarla: app-web/CONFIGURAR-GOOGLE-SHEETS.md.
//
// Secretos (se ponen con "supabase secrets set", nunca en el repo):
//   HOJA_SECRETO            el mismo texto que la cabecera x-secreto-hoja del webhook
//   GOOGLE_CUENTA_SERVICIO  el JSON de la clave de la cuenta de servicio de Google
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los pone Supabase.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import {
  type CuentaServicio,
  URL_TOKEN,
  copiarEnLotes,
  crearJwt,
  debeCopiar,
  filaDePago,
  filaDeRango,
  idDeHoja,
  secretoCorrecto,
  urlAgregar,
  urlCambiar,
} from './fila.ts';

// Un pago tal como lo devuelve tomar_pagos_para_hoja() (sin celular).
type Pendiente = {
  id: string;
  fila_hoja: number | null;
  fecha: string;
  nombre_cliente: string;
  monto: number;
  vence_despues: string;
  anulado: boolean;
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);

const responder = (estado: number, texto: string) => new Response(texto, { status: estado });

Deno.serve(async (pedido) => {
  // Solo el webhook conoce el secreto.
  const recibido = pedido.headers.get('x-secreto-hoja');
  if (!(await secretoCorrecto(recibido, Deno.env.get('HOJA_SECRETO')))) {
    return responder(401, 'sin permiso');
  }

  const evento = await pedido.json().catch(() => null);
  if (!debeCopiar(evento)) return responder(200, 'nada que copiar');

  // ¿El gym tiene hoja? Si no, no hay nada que hacer.
  const gimnasioId: string = evento.record.gimnasio_id;
  const { data: gym, error } = await supabase
    .from('gimnasios')
    .select('hoja_url')
    .eq('id', gimnasioId)
    .single();
  if (error) return responder(500, error.message);
  const idHoja = gym.hoja_url ? idDeHoja(gym.hoja_url) : null;
  if (!idHoja) return responder(200, 'el gym no tiene hoja');

  try {
    const token = await tokenDeGoogle();
    // De a 20, hasta que no quede ninguno o pase un minuto (ver fila.ts).
    const copiados = await copiarEnLotes<Pendiente>({
      tomar: () => llamar<Pendiente[]>('tomar_pagos_para_hoja', { p_gimnasio: gimnasioId }),
      copiar: (pago) => copiar(idHoja, token, pago),
      soltar: (ids) => llamar<void>('soltar_pagos_hoja', { p_pagos: ids }),
      ahora: Date.now,
    });
    return responder(200, `listo: ${copiados} copiados`);
  } catch (fallo) {
    // Lo que no se copió sigue pendiente: se vuelve a intentar con el próximo pago.
    console.error(fallo);
    return responder(500, String(fallo));
  }
});

// Llama una función SQL con la service role; si falla, lanza el error.
async function llamar<T>(funcion: string, argumentos: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(funcion, argumentos);
  if (error) throw new Error(error.message);
  return data as T;
}

// Escribe un pago en la hoja: fila nueva al final, o la suya si ya tenía.
// Solo si Google respondió bien se marca como copiado.
async function copiar(idHoja: string, token: string, pago: Pendiente): Promise<void> {
  const fila = filaDePago({
    fecha: pago.fecha,
    nombreCliente: pago.nombre_cliente,
    monto: pago.monto,
    venceDespues: pago.vence_despues,
    anulado: pago.anulado,
  });
  const nueva = pago.fila_hoja === null;
  const respuesta = await fetch(nueva ? urlAgregar(idHoja) : urlCambiar(idHoja, pago.fila_hoja!), {
    method: nueva ? 'POST' : 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ values: [fila] }),
  });
  if (!respuesta.ok) throw new Error(`Google respondió ${respuesta.status}: ${await respuesta.text()}`);

  const resultado = await respuesta.json();
  const numero = nueva ? filaDeRango(resultado.updates?.updatedRange ?? '') : pago.fila_hoja;
  if (numero === null) throw new Error('Google no dijo en qué fila quedó el pago');

  await llamar('terminar_pago_hoja', { p_pago: pago.id, p_fila: numero, p_anulado: pago.anulado });
}

// Cambia el JWT de la cuenta de servicio por un token de Google (vale 1 hora).
async function tokenDeGoogle(): Promise<string> {
  const cuenta: CuentaServicio = JSON.parse(Deno.env.get('GOOGLE_CUENTA_SERVICIO') ?? '');
  const jwt = await crearJwt(cuenta, Math.floor(Date.now() / 1000));
  const respuesta = await fetch(URL_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!respuesta.ok) throw new Error(`Google no dio el permiso: ${await respuesta.text()}`);
  return (await respuesta.json()).access_token;
}
