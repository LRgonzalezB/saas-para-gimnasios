/* =====================================================================
   DATOS DE EJEMPLO DE LA DEMO
   ---------------------------------------------------------------------
   Aquí puedes cambiar nombres, precios, rutinas y ejercicios sin tocar
   el resto del código. Todo lo que ves en la demo sale de este archivo.

   - "venceEnDias": cuántos días le quedan a ese cliente contando desde
     HOY. Un número negativo significa que ya está vencido.
     (Así la demo siempre se ve actual, la abras el día que la abras.)
   ===================================================================== */

const GYM = {
  nombre: "Gym Fuerza Barrio",          // nombre que aparece arriba
  mensualidad: 70,                       // en soles
  diasPorMensualidad: 30                 // cuántos días suma un pago
};

/* El cliente que "ha iniciado sesión" en la vista de cliente */
const CLIENTE_ACTUAL_ID = 1;

const CLIENTES = [
  { id: 1,  nombre: "Lucía Ramos",     venceEnDias: 12,  objetivo: "Hipertrofia", nivel: "Principiante" },
  { id: 2,  nombre: "Carlos Huamán",   venceEnDias: -4 },
  { id: 3,  nombre: "Diego Paredes",   venceEnDias: 2 },
  { id: 4,  nombre: "María Quispe",    venceEnDias: 25 },
  { id: 5,  nombre: "José Torres",     venceEnDias: -11 },
  { id: 6,  nombre: "Ana Flores",      venceEnDias: 5 },
  { id: 7,  nombre: "Renzo Castillo",  venceEnDias: 18 },
  { id: 8,  nombre: "Valeria Mendoza", venceEnDias: 0 },
  { id: 9,  nombre: "Luis Chávez",     venceEnDias: -1 },
  { id: 10, nombre: "Camila Rojas",    venceEnDias: 29 },
  { id: 11, nombre: "Jorge Vargas",    venceEnDias: 7 },
  { id: 12, nombre: "Sofía Gutiérrez", venceEnDias: 14 }
];

/* Ejercicios. "pasos" es la explicación que ve el cliente.
   "animacion" elige la figura de ejemplo: "sentadilla", "flexion",
   "press", "swing" o "remo". Cuando tengas videos, aquí irá el archivo. */
const EJERCICIOS = {
  sentadilla:  { nombre: "Sentadilla con barra", animacion: "sentadilla",
    pasos: ["Barra apoyada en la parte alta de la espalda.", "Pies al ancho de hombros, puntas un poco hacia afuera.", "Baja como si te sentaras, rodillas en la dirección de los pies.", "Sube empujando el suelo, espalda recta."] },
  prensa:      { nombre: "Prensa de piernas", animacion: "sentadilla",
    pasos: ["Espalda pegada al respaldo.", "Baja hasta que las rodillas formen 90°.", "Empuja sin bloquear las rodillas arriba."] },
  zancadas:    { nombre: "Zancadas con mancuernas", animacion: "sentadilla",
    pasos: ["Un paso largo hacia adelante.", "Baja la rodilla de atrás casi hasta el suelo.", "Vuelve empujando con la pierna de adelante."] },
  flexiones:   { nombre: "Flexiones de pecho", animacion: "flexion",
    pasos: ["Manos un poco más abiertas que los hombros.", "Cuerpo recto de cabeza a talones.", "Baja el pecho casi al suelo y sube."] },
  fondos:      { nombre: "Fondos en banco", animacion: "flexion",
    pasos: ["Manos en el borde del banco, piernas estiradas.", "Baja doblando los codos hacia atrás.", "Sube estirando los brazos."] },
  dominadas:   { nombre: "Dominadas asistidas", animacion: "remo",
    pasos: ["Agarra la barra con las palmas hacia adelante.", "Sube llevando el pecho a la barra.", "Baja despacio, controlando."] },
  remo:        { nombre: "Remo con mancuerna", animacion: "remo",
    pasos: ["Rodilla y mano apoyadas en el banco.", "Tira de la mancuerna hacia la cadera.", "Baja despacio sin girar el tronco."] },
  press:       { nombre: "Press de banca", animacion: "press",
    pasos: ["Ojos debajo de la barra, pies firmes en el suelo.", "Baja la barra al centro del pecho.", "Empuja hacia arriba sin rebotar."] },
  swing:       { nombre: "Swing con pesa rusa", animacion: "swing",
    pasos: ["Pesa entre las piernas, cadera hacia atrás.", "Empuja la cadera adelante con fuerza.", "La pesa sube hasta el pecho por la inercia, no por los brazos."] },
  gobletKb:    { nombre: "Sentadilla goblet con pesa rusa", animacion: "sentadilla",
    pasos: ["Pesa rusa pegada al pecho.", "Baja manteniendo el pecho arriba.", "Sube empujando con los talones."] },
  burpees:     { nombre: "Burpees", animacion: "flexion",
    pasos: ["Baja a cuclillas y apoya las manos.", "Salta con los pies atrás a posición de plancha.", "Vuelve y salta hacia arriba."] }
};

/* Rutinas del catálogo. "equipo" sirve para mostrar solo las que el
   gimnasio puede hacer (ver EQUIPO en el panel de super admin).
   "dias": lista de días con sus ejercicios (id, series x repeticiones). */
const RUTINAS = [
  { id: "hip-ini", nombre: "Hipertrofia para empezar", objetivo: "Hipertrofia", nivel: "Principiante",
    entrenador: "Entrenador de hipertrofia", equipo: ["barra", "mancuernas", "maquinas"],
    dias: [
      { nombre: "Lunes · Piernas", ejercicios: [["sentadilla", "4 × 10"], ["prensa", "3 × 12"], ["zancadas", "3 × 10 por pierna"]] },
      { nombre: "Miércoles · Empuje", ejercicios: [["press", "4 × 10"], ["fondos", "3 × 12"], ["flexiones", "3 × al fallo"]] },
      { nombre: "Viernes · Tirón", ejercicios: [["dominadas", "4 × 8"], ["remo", "3 × 12 por brazo"]] }
    ] },
  { id: "cal-ini", nombre: "Calistenia desde cero", objetivo: "Fuerza con tu peso", nivel: "Principiante",
    entrenador: "Entrenador de calistenia", equipo: [],
    dias: [
      { nombre: "Lunes · Cuerpo completo", ejercicios: [["flexiones", "4 × 8"], ["zancadas", "3 × 10"], ["fondos", "3 × 10"]] },
      { nombre: "Jueves · Cuerpo completo", ejercicios: [["dominadas", "4 × 5"], ["burpees", "3 × 10"]] }
    ] },
  { id: "kb-quema", nombre: "Pesa rusa para bajar de peso", objetivo: "Bajar de peso", nivel: "Intermedio",
    entrenador: "Por confirmar", equipo: ["pesas rusas"],
    dias: [
      { nombre: "Martes · Circuito", ejercicios: [["swing", "5 × 15"], ["gobletKb", "4 × 12"], ["burpees", "4 × 10"]] },
      { nombre: "Sábado · Circuito", ejercicios: [["swing", "6 × 12"], ["gobletKb", "4 × 15"]] }
    ] },
  { id: "hip-int", nombre: "Hipertrofia intermedia", objetivo: "Hipertrofia", nivel: "Intermedio",
    entrenador: "Entrenador de hipertrofia", equipo: ["barra", "mancuernas"],
    dias: [
      { nombre: "Lunes · Piernas", ejercicios: [["sentadilla", "5 × 6"], ["zancadas", "4 × 10"]] },
      { nombre: "Jueves · Torso", ejercicios: [["press", "5 × 6"], ["remo", "4 × 10"], ["dominadas", "4 × 6"]] }
    ] }
];

/* Qué rutina tiene asignada el cliente actual */
const RUTINA_DEL_CLIENTE = "hip-ini";

/* ---------------- Panel de super admin (tú) ---------------- */
const EQUIPO = ["barra", "mancuernas", "maquinas", "pesas rusas"];

const GIMNASIOS = [
  { id: 1, nombre: "Gym Fuerza Barrio", clientes: 100, cuota: 180, pagado: true,  activo: true,  equipo: ["barra", "mancuernas", "maquinas"] },
  { id: 2, nombre: "Box Norte",         clientes: 60,  cuota: 150, pagado: false, activo: true,  equipo: ["barra", "pesas rusas"] },
  { id: 3, nombre: "Calistenia Parque", clientes: 35,  cuota: 120, pagado: false, activo: false, equipo: [] }
];
