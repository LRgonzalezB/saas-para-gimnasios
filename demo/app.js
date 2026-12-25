/* =====================================================================
   LÓGICA DE LA DEMO
   Está dividida en bloques con títulos en MAYÚSCULAS:
     1. FECHAS            → cálculo de días restantes
     2. ESTADO GUARDADO   → lo que cambias en la demo (pagos, progreso…)
     3. VISTA CLIENTE     → Inicio, Entrada (QR), Rutinas, Progreso
     4. VISTA DUEÑO       → pagos y vencidos
     5. VISTA SUPER ADMIN → gimnasios que te pagan
     6. PIEZAS COMUNES    → ventana de detalle, figura animada, avisos
     7. ARRANQUE          → qué vista se muestra al abrir
   Los textos y datos de ejemplo están en datos.js.
   ===================================================================== */
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ======================= 1. FECHAS ======================= */
const DIA = 86400000;
function hoy() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function sumarDias(fecha, n) { const d = new Date(fecha); d.setDate(d.getDate() + n); return d; }
function aTexto(fecha) { const d = new Date(fecha); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function deTexto(t) { const [a, m, d] = t.split("-").map(Number); return new Date(a, m - 1, d); }
function diasQueQuedan(vence) { return Math.round((deTexto(vence) - hoy()) / DIA); }
function fechaBonita(t) { return deTexto(t).toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" }); }

/* Clasifica a un cliente según los días que le quedan */
function situacion(vence) {
  const d = diasQueQuedan(vence);
  if (d < 0) return { tipo: "mal", texto: `Vencida hace ${-d} ${-d === 1 ? "día" : "días"}` };
  if (d === 0) return { tipo: "aviso", texto: "Vence hoy" };
  if (d <= 7) return { tipo: "aviso", texto: `Vence en ${d} ${d === 1 ? "día" : "días"}` };
  return { tipo: "ok", texto: `Al día · ${d} días` };
}

/* ======================= 2. ESTADO GUARDADO ======================= */
/* La demo guarda tus cambios en este navegador. El botón "Reiniciar demo"
   lo borra y vuelve a los datos de datos.js. */
const CLAVE = "demoGym_v1";
function estadoInicial() {
  return {
    clientes: CLIENTES.map(c => ({ id: c.id, nombre: c.nombre, vence: aTexto(sumarDias(hoy(), c.venceEnDias)) })),
    gimnasios: GIMNASIOS.map(g => ({ ...g, equipo: [...g.equipo] })),
    rutina: RUTINA_DEL_CLIENTE,
    asistencias: [aTexto(sumarDias(hoy(), -1)), aTexto(sumarDias(hoy(), -3)), aTexto(sumarDias(hoy(), -5)), aTexto(sumarDias(hoy(), -8))],
    progreso: [
      { ej: "sentadilla", peso: 40, reps: 10, fecha: aTexto(sumarDias(hoy(), -21)) },
      { ej: "sentadilla", peso: 45, reps: 10, fecha: aTexto(sumarDias(hoy(), -14)) },
      { ej: "sentadilla", peso: 50, reps: 8, fecha: aTexto(sumarDias(hoy(), -7)) },
      { ej: "press", peso: 30, reps: 10, fecha: aTexto(sumarDias(hoy(), -9)) }
    ]
  };
}
let E;
try { E = JSON.parse(localStorage.getItem(CLAVE)) || estadoInicial(); } catch { E = estadoInicial(); }
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch {} }
function reiniciar() { try { localStorage.removeItem(CLAVE); } catch {} E = estadoInicial(); dibujar(); }

const yo = () => E.clientes.find(c => c.id === CLIENTE_ACTUAL_ID);
const rutinaActual = () => RUTINAS.find(r => r.id === E.rutina) || RUTINAS[0];

/* ======================= 3. VISTA CLIENTE ======================= */
let pestana = "inicio";

function vistaCliente() {
  const tabs = { inicio: clienteInicio, entrada: clienteEntrada, rutinas: clienteRutinas, progreso: clienteProgreso };
  return tabs[pestana]();
}

function tarjetaEstado(c) {
  const d = diasQueQuedan(c.vence);
  const s = situacion(c.vence);
  if (d < 0) return `<div class="estado mal"><span class="txt">Tu mensualidad venció</span><span class="num">${-d}</span><span>días de atraso · venció el ${fechaBonita(c.vence)}</span></div>`;
  return `<div class="estado ${s.tipo}"><span class="txt">Mensualidad activa</span><span class="num">${d}</span><span>${d === 1 ? "día" : "días"} restantes · próximo pago el ${fechaBonita(c.vence)}</span></div>`;
}

/* Qué día de la rutina toca hoy: va rotando con cada día de la semana */
function diaDeHoy(r) { return r.dias[hoy().getDay() % r.dias.length]; }

function clienteInicio() {
  const c = yo(), r = rutinaActual(), dia = diaDeHoy(r);
  return `
  <section>
    <p class="sub">Hola, ${esc(c.nombre.split(" ")[0])}</p>
    ${tarjetaEstado(c)}
  </section>
  <section>
    <h2>Tu entrenamiento de hoy</h2>
    <p class="sub">${esc(dia.nombre)} · ${esc(r.nombre)}</p>
    <ul class="lista">${dia.ejercicios.map(([id, series]) => `
      <li><button class="fila" data-ej="${id}">
        <span class="info"><b>${esc(EJERCICIOS[id].nombre)}</b><span class="sub">${esc(series)} · toca para ver cómo se hace</span></span>›
      </button></li>`).join("")}
    </ul>
  </section>
  <section>
    <h3>Este mes viniste ${asistenciasDelMes()} veces</h3>
    <p class="sub">Se cuenta sola cuando escaneas el QR de la entrada.</p>
  </section>`;
}

function asistenciasDelMes() {
  const h = hoy();
  return E.asistencias.filter(t => { const d = deTexto(t); return d.getMonth() === h.getMonth() && d.getFullYear() === h.getFullYear(); }).length;
}

/* QR de ejemplo: un dibujo fijo que parece un código QR */
function dibujoQR() {
  let s = "", n = 21;
  const marca = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#000"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#000"/>`;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const enEsquina = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
    if (!enEsquina && ((x * 7 + y * 13 + x * y) % 5 < 2)) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="#000"/>`;
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="Código QR de ejemplo">${s}${marca(0, 0)}${marca(14, 0)}${marca(0, 14)}</svg>`;
}

function clienteEntrada() {
  return `
  <section>
    <h2>Entrada al gym</h2>
    <p class="sub">Este código estaría impreso en la puerta. El cliente lo escanea con su móvil al llegar.</p>
    <div class="qr">${dibujoQR()}</div>
    <button class="btn full" id="escanear">Simular escaneo al entrar</button>
    <p class="sub" style="margin-top:10px">Solo cuenta una entrada por día.</p>
  </section>`;
}

function escanear() {
  const c = yo(), d = diasQueQuedan(c.vence), t = aTexto(hoy());
  const nueva = !E.asistencias.includes(t);
  if (nueva && d >= 0) { E.asistencias.push(t); guardar(); }
  abrirHoja(d >= 0
    ? `<div class="pase ok"><span>✓ Puede entrar</span><span class="grande">${esc(c.nombre)}</span><span>Mensualidad activa · le quedan ${d} días</span><span>${nueva ? "Asistencia registrada" : "Ya registró su entrada hoy"} · ${asistenciasDelMes()} este mes</span></div>`
    : `<div class="pase mal"><span>✕ Mensualidad vencida</span><span class="grande">${esc(c.nombre)}</span><span>Venció el ${fechaBonita(c.vence)}</span><span>Acércate al dueño para renovar</span></div>`,
    "Al escanear");
  dibujar();
}

let filtroObjetivo = "Todas";
function clienteRutinas() {
  const objetivos = ["Todas", ...new Set(RUTINAS.map(r => r.objetivo))];
  const equipoGym = (E.gimnasios.find(g => g.nombre === GYM.nombre) || { equipo: EQUIPO }).equipo;
  const posibles = RUTINAS.filter(r => r.equipo.every(e => equipoGym.includes(e)));
  const lista = posibles.filter(r => filtroObjetivo === "Todas" || r.objetivo === filtroObjetivo);
  const ocultas = RUTINAS.length - posibles.length;
  return `
  <section>
    <h2>Rutinas</h2>
    <p class="sub">Hechas por entrenadores. Solo ves las que se pueden hacer con el equipo de este gym.</p>
    <div class="chips">${objetivos.map(o => `<button class="chip" data-obj="${esc(o)}" aria-pressed="${o === filtroObjetivo}">${esc(o)}</button>`).join("")}</div>
    <ul class="lista">${lista.map(r => `
      <li><button class="fila" data-rut="${r.id}">
        <span class="info"><b>${esc(r.nombre)}</b><span class="sub">${esc(r.nivel)} · ${r.dias.length} días por semana${r.id === E.rutina ? " · <strong>tu rutina</strong>" : ""}</span></span>›
      </button></li>`).join("") || `<li class="sub">No hay rutinas para este objetivo con el equipo del gym.</li>`}
    </ul>
    ${ocultas ? `<p class="sub" style="margin-top:10px">${ocultas} rutina${ocultas > 1 ? "s" : ""} oculta${ocultas > 1 ? "s" : ""} porque el gym no tiene el equipo.</p>` : ""}
  </section>`;
}

function verRutina(id) {
  const r = RUTINAS.find(x => x.id === id);
  abrirHoja(`
    <p class="sub">${esc(r.objetivo)} · ${esc(r.nivel)} · ${esc(r.entrenador)}</p>
    ${r.dias.map(d => `<h3 style="margin-top:16px">${esc(d.nombre)}</h3>
      <ul class="lista">${d.ejercicios.map(([e, s]) => `<li><button class="fila" data-ej="${e}"><span class="info"><b>${esc(EJERCICIOS[e].nombre)}</b><span class="sub">${esc(s)}</span></span>›</button></li>`).join("")}</ul>`).join("")}
    <button class="btn full" style="margin-top:18px" data-usar="${r.id}" ${r.id === E.rutina ? "disabled" : ""}>${r.id === E.rutina ? "Ya es tu rutina" : "Usar esta rutina"}</button>`,
    r.nombre);
}

function verEjercicio(id) {
  const ej = EJERCICIOS[id];
  const ultimos = E.progreso.filter(p => p.ej === id).slice(-3).reverse();
  abrirHoja(`
    ${figura(ej.animacion)}
    <ol class="pasos">${ej.pasos.map(p => `<li>${esc(p)}</li>`).join("")}</ol>
    <h3 style="margin-top:18px">Registrar lo que hiciste</h3>
    <form id="form-registro" data-ej="${id}">
      <div class="campos">
        <label>Peso (kg)<input type="number" id="reg-peso" inputmode="decimal" min="0" step="0.5" required></label>
        <label>Repeticiones<input type="number" id="reg-reps" inputmode="numeric" min="1" required></label>
      </div>
      <button class="btn full" style="margin-top:10px">Guardar</button>
    </form>
    ${ultimos.length ? `<p class="sub" style="margin-top:12px">Últimas veces: ${ultimos.map(p => `${p.peso} kg × ${p.reps}`).join(" · ")}</p>` : ""}`,
    ej.nombre);
}

function clienteProgreso() {
  const porEjercicio = {};
  E.progreso.forEach(p => { porEjercicio[p.ej] = Math.max(porEjercicio[p.ej] || 0, p.peso); });
  const max = Math.max(1, ...Object.values(porEjercicio));
  const recientes = [...E.progreso].reverse().slice(0, 8);
  return `
  <section>
    <h2>Tu progreso</h2>
    <p class="sub">Tu mejor peso en cada ejercicio.</p>
    ${Object.entries(porEjercicio).map(([ej, kg]) => `
      <div class="barra"><span><b>${esc(EJERCICIOS[ej].nombre)}</b> · ${kg} kg</span>
      <div class="fondo"><div class="relleno" style="width:${(kg / max) * 100}%"></div></div></div>`).join("") || `<p class="sub">Aún no registras nada. Abre un ejercicio y guarda tu peso.</p>`}
  </section>
  <section>
    <h3>Últimos registros</h3>
    <ul class="lista">${recientes.map(p => `<li class="fila"><span class="info"><b>${esc(EJERCICIOS[p.ej].nombre)}</b><span class="sub">${fechaBonita(p.fecha)}</span></span>${p.peso} kg × ${p.reps}</li>`).join("")}</ul>
  </section>
  <section>
    <h3>Próximamente: ranking del gym</h3>
    <p class="sub">Top de asistencia del mes y tops por ejercicio (sentadilla, press de banca…) por categoría, con video de prueba que aprueba el dueño.</p>
  </section>`;
}

/* ======================= 4. VISTA DUEÑO ======================= */
let grupoDueno = "mal", busqueda = "";

function vistaDueno() {
  const conSit = E.clientes.map(c => ({ ...c, s: situacion(c.vence), d: diasQueQuedan(c.vence) }));
  const grupos = {
    mal: conSit.filter(c => c.d < 0),
    aviso: conSit.filter(c => c.d >= 0 && c.d <= 7),
    ok: conSit.filter(c => c.d > 7)
  };
  const nombres = { mal: "Vencidos", aviso: "Vencen esta semana", ok: "Al día" };
  const q = busqueda.trim().toLowerCase();
  const lista = (q ? conSit.filter(c => c.nombre.toLowerCase().includes(q)) : grupos[grupoDueno]).sort((a, b) => a.d - b.d);
  return `
  <section>
    <h2>Pagos</h2>
    <p class="sub">${E.clientes.length} clientes · mensualidad de S/ ${GYM.mensualidad}</p>
    <div class="cifras" style="margin-top:12px">
      ${["mal", "aviso", "ok"].map(g => `<button class="cifra ${g}" data-grupo="${g}" style="border:0;text-align:start;color:inherit" aria-pressed="${g === grupoDueno}"><div class="n">${grupos[g].length}</div><div class="sub">${nombres[g]}</div></button>`).join("")}
    </div>
    ${grupos.mal.length ? `<p class="alerta">Te deben <b>S/ ${grupos.mal.length * GYM.mensualidad}</b> este mes (${grupos.mal.length} × S/ ${GYM.mensualidad}).</p>` : ""}
  </section>
  <section>
    <input type="search" id="buscar" placeholder="Buscar cliente por nombre" value="${esc(busqueda)}" aria-label="Buscar cliente">
    <h3 style="margin-top:16px">${q ? "Resultados" : nombres[grupoDueno]}</h3>
    <ul class="lista">${lista.map(c => `
      <li class="fila"><span class="punto ${c.s.tipo}"></span>
        <span class="info"><b>${esc(c.nombre)}</b><span class="sub">${c.s.texto} · ${fechaBonita(c.vence)}</span></span>
        <button class="btn chico" data-pago="${c.id}">Pagó hoy</button></li>`).join("") || `<li class="sub">Nadie en esta lista.</li>`}
    </ul>
  </section>
  <section>
    <h3>Nuevo cliente</h3>
    <form id="form-nuevo" class="campos" style="grid-template-columns:minmax(0,1fr) auto">
      <input type="text" id="nuevo-nombre" placeholder="Nombre y apellido" required aria-label="Nombre del nuevo cliente">
      <button class="btn">Agregar</button>
    </form>
    <p class="sub" style="margin-top:6px">Se agrega con su primer mes pagado desde hoy.</p>
  </section>`;
}

function registrarPago(id) {
  const c = E.clientes.find(x => x.id === id);
  const antes = c.vence;
  /* Si estaba vencido, el nuevo mes cuenta desde hoy.
     Si aún le quedaban días, se suman al final. */
  const base = diasQueQuedan(c.vence) < 0 ? hoy() : deTexto(c.vence);
  c.vence = aTexto(sumarDias(base, GYM.diasPorMensualidad));
  guardar(); dibujar();
  avisar(`${c.nombre}: pagado hasta el ${fechaBonita(c.vence)}`, () => { c.vence = antes; guardar(); dibujar(); });
}

/* ======================= 5. VISTA SUPER ADMIN ======================= */
function vistaAdmin() {
  const g = E.gimnasios;
  const cobrado = g.filter(x => x.pagado).reduce((s, x) => s + x.cuota, 0);
  const pendiente = g.filter(x => !x.pagado && x.activo).reduce((s, x) => s + x.cuota, 0);
  return `
  <section>
    <h2>Tus gimnasios</h2>
    <p class="sub">Lo que te pagan los gimnasios por usar la app.</p>
    <div class="cifras" style="margin-top:12px">
      <div class="cifra"><div class="n">${g.filter(x => x.activo).length}</div><div class="sub">Activos</div></div>
      <div class="cifra ok"><div class="n">${cobrado}</div><div class="sub">S/ cobrado este mes</div></div>
      <div class="cifra mal"><div class="n">${pendiente}</div><div class="sub">S/ pendiente</div></div>
    </div>
  </section>
  <section class="lista">${g.map(x => `
    <div class="gym-card">
      <div class="top" style="display:flex;justify-content:space-between;gap:10px;align-items:start">
        <div><h3>${esc(x.nombre)}</h3><p class="sub">${x.clientes} clientes · S/ ${x.cuota} al mes</p></div>
        <span class="etq ${!x.activo ? "gris" : x.pagado ? "ok" : "mal"}">${!x.activo ? "Suspendido" : x.pagado ? "Pagado" : "Debe"}</span>
      </div>
      <div class="acciones">
        ${x.activo && !x.pagado ? `<button class="btn chico" data-gpago="${x.id}">Marcar pagado</button>` : ""}
        <button class="btn chico sec" data-gact="${x.id}">${x.activo ? "Suspender" : "Reactivar"}</button>
      </div>
      <div><span class="sub">Equipo que tiene (decide qué rutinas ven sus clientes):</span>
        <div class="chips">${EQUIPO.map(e => `<button class="chip" data-geq="${x.id}" data-eq="${esc(e)}" aria-pressed="${x.equipo.includes(e)}">${esc(e)}</button>`).join("")}</div>
      </div>
    </div>`).join("")}
  </section>
  <section><p class="sub">Si suspendes un gym, sus clientes y su dueño verían un aviso en lugar de la app.</p></section>`;
}

/* ======================= 6. PIEZAS COMUNES ======================= */

/* Figura animada de ejemplo. Alterna dos posturas (p1 y p2).
   Cuando grabes los videos, esto se cambia por <video>. */
const POSTURAS = {
  sentadilla: [
    `<circle cx="60" cy="20" r="8"/><path d="M60 30V62M60 62L52 86L52 110M60 62L68 86L68 110M60 36L44 32M60 36L76 32"/><path d="M34 32H86" stroke-width="7"/>`,
    `<circle cx="68" cy="46" r="8"/><path d="M64 56L48 80M48 80L72 88L66 110M48 80L74 92L70 110M64 60L46 56M64 60L84 56"/><path d="M38 56H92" stroke-width="7"/>`
  ],
  flexion: [
    `<circle cx="22" cy="64" r="8"/><path d="M32 70L104 104M38 73L38 108"/>`,
    `<circle cx="22" cy="88" r="8"/><path d="M32 94L104 106M38 96L52 92L42 108"/>`
  ],
  swing: [
    `<circle cx="36" cy="48" r="8"/><path d="M42 56L64 74M64 74L58 92L56 110M64 74L68 92L66 110M46 60L58 90"/><circle class="peso" cx="58" cy="96" r="7"/>`,
    `<circle cx="60" cy="20" r="8"/><path d="M60 30V62M60 62L54 86L54 110M60 62L66 86L66 110M60 36L92 40"/><circle class="peso" cx="99" cy="40" r="7"/>`
  ],
  press: [
    `<path d="M20 84H100M34 84V110M86 84V110" class="suelo"/><circle cx="26" cy="74" r="8"/><path d="M34 76H84M84 76L92 96L98 110M46 76V44"/><path d="M28 44H64" stroke-width="7"/>`,
    `<path d="M20 84H100M34 84V110M86 84V110" class="suelo"/><circle cx="26" cy="74" r="8"/><path d="M34 76H84M84 76L92 96L98 110M46 76L38 64L46 66"/><path d="M28 64H64" stroke-width="7"/>`
  ],
  remo: [
    `<circle cx="28" cy="52" r="8"/><path d="M36 58L80 64M80 64L78 110M80 64L90 110M44 60L44 90"/><rect class="peso" x="36" y="90" width="16" height="8" rx="3"/>`,
    `<circle cx="28" cy="52" r="8"/><path d="M36 58L80 64M80 64L78 110M80 64L90 110M44 60L60 74L52 66"/><rect class="peso" x="46" y="62" width="16" height="8" rx="3"/>`
  ]
};
function figura(tipo) {
  const [a, b] = POSTURAS[tipo] || POSTURAS.sentadilla;
  return `<div class="figura"><svg viewBox="0 0 120 120" role="img" aria-label="Animación de ejemplo del ejercicio"><path class="suelo" d="M8 112H112"/><g class="p1">${a}</g><g class="p2">${b}</g></svg><small>Ejemplo · aquí irá tu video</small></div>`;
}

function abrirHoja(html, titulo) {
  $("hoja").innerHTML = `<div class="top"><h2>${esc(titulo)}</h2><button class="cerrar" id="cerrar" aria-label="Cerrar">×</button></div>${html}`;
  $("velo").hidden = false;
  $("cerrar").focus();
}
function cerrarHoja() { $("velo").hidden = true; }

let deshacer = null, temporizador;
function avisar(texto, alDeshacer) {
  $("toast-txt").textContent = texto;
  deshacer = alDeshacer;
  $("toast-btn").hidden = !alDeshacer;
  $("toast").hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { $("toast").hidden = true; }, 5000);
}

/* ======================= 7. ARRANQUE ======================= */
function vistaActual() { return ["cliente", "dueno", "admin"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "cliente"; }

function dibujar() {
  const v = vistaActual();
  $("nombre-gym").textContent = GYM.nombre;
  document.querySelectorAll(".roles a").forEach(a => a.toggleAttribute("aria-current", a.hash === "#" + v));
  $("barra-cliente").hidden = v !== "cliente";
  document.querySelectorAll("#barra-cliente button").forEach(b => b.toggleAttribute("aria-current", b.dataset.tab === pestana));
  const html = v === "cliente" ? vistaCliente() : v === "dueno" ? vistaDueno() : vistaAdmin();
  $("pantalla").innerHTML = html + `<p class="aviso-demo">Datos de ejemplo. Tus cambios se guardan solo en este navegador. <button class="btn chico sec" id="reiniciar">Reiniciar demo</button></p>`;
}

/* Un solo "escuchador" de clics para toda la página */
document.addEventListener("click", e => {
  const t = e.target.closest("button, [data-tab]");
  if (!t) { if (e.target === $("velo")) cerrarHoja(); return; }
  const d = t.dataset;
  if (d.tab) { pestana = d.tab; dibujar(); scrollTo(0, 0); }
  else if (t.id === "cerrar") cerrarHoja();
  else if (t.id === "reiniciar") reiniciar();
  else if (t.id === "escanear") escanear();
  else if (t.id === "toast-btn") { deshacer?.(); $("toast").hidden = true; }
  else if (d.ej) verEjercicio(d.ej);
  else if (d.rut) verRutina(d.rut);
  else if (d.usar) { E.rutina = d.usar; guardar(); cerrarHoja(); pestana = "inicio"; dibujar(); avisar("Rutina cambiada"); }
  else if (d.obj) { filtroObjetivo = d.obj; dibujar(); }
  else if (d.grupo) { grupoDueno = d.grupo; busqueda = ""; dibujar(); }
  else if (d.pago) registrarPago(Number(d.pago));
  else if (d.gpago) { const g = E.gimnasios.find(x => x.id == d.gpago); g.pagado = true; guardar(); dibujar(); avisar(`${g.nombre} marcado como pagado`, () => { g.pagado = false; guardar(); dibujar(); }); }
  else if (d.gact) { const g = E.gimnasios.find(x => x.id == d.gact); g.activo = !g.activo; guardar(); dibujar(); avisar(`${g.nombre} ${g.activo ? "reactivado" : "suspendido"}`, () => { g.activo = !g.activo; guardar(); dibujar(); }); }
  else if (d.geq) {
    const g = E.gimnasios.find(x => x.id == d.geq);
    g.equipo = g.equipo.includes(d.eq) ? g.equipo.filter(x => x !== d.eq) : [...g.equipo, d.eq];
    guardar(); dibujar();
  }
});

document.addEventListener("submit", e => {
  e.preventDefault();
  if (e.target.id === "form-registro") {
    const peso = Number($("reg-peso").value), reps = Number($("reg-reps").value);
    E.progreso.push({ ej: e.target.dataset.ej, peso, reps, fecha: aTexto(hoy()) });
    guardar(); cerrarHoja(); dibujar(); avisar(`Guardado: ${peso} kg × ${reps}`);
  }
  if (e.target.id === "form-nuevo") {
    const nombre = $("nuevo-nombre").value.trim();
    if (!nombre) return;
    const id = Math.max(0, ...E.clientes.map(c => c.id)) + 1;
    E.clientes.push({ id, nombre, vence: aTexto(sumarDias(hoy(), GYM.diasPorMensualidad)) });
    guardar(); grupoDueno = "ok"; dibujar(); avisar(`${nombre} agregado`);
  }
});

/* El buscador filtra mientras escribes */
document.addEventListener("input", e => {
  if (e.target.id !== "buscar") return;
  busqueda = e.target.value;
  const pos = e.target.selectionStart;
  dibujar();
  const b = $("buscar"); b.focus(); b.setSelectionRange(pos, pos);
});

document.addEventListener("keydown", e => { if (e.key === "Escape") cerrarHoja(); });
addEventListener("hashchange", () => { cerrarHoja(); dibujar(); scrollTo(0, 0); });
dibujar();
}
