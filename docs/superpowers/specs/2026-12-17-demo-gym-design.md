# Diseño corto: demo clicable para el primer gimnasio

## Para qué
Enseñarle al dueño del gym piloto (≈100 clientes, 70 S/ al mes, todo en cuaderno, sin entrenadores)
en 10 minutos, desde el móvil, cómo sería la app. No es la app real: datos inventados, nada se guarda en un servidor.
Si al dueño le interesa, la app real se diseña sobre lo que él diga.

## Qué muestra (primera versión acordada con F)
- Cliente: QR de entrada → verde/rojo con días restantes; entrenamiento de hoy; catálogo de rutinas
  por objetivo y nivel con la explicación/video de cada ejercicio; registrar peso y repeticiones.
- Dueño: botón "pagó hoy" (suma 30 días); listas de vencidos, vencen esta semana y al día; buscador.
- Super admin (F): gimnasios, si le pagaron, suspender/reactivar, equipo que tiene cada gym.
- Para después (fuera de la demo): ranking de asistencia, tops por ejercicio con video + aprobación del dueño, asistente IA.

## Enfoques considerados
1. **HTML + CSS + JavaScript sin herramientas (elegido).** F sabe algo de HTML/JS y quiere poder tocarlo;
   se abre en cualquier móvil; los datos de ejemplo van en un archivo aparte (`datos.js`) fácil de editar.
2. React/Next.js: es lo que probablemente use la app real, pero para F sería difícil de modificar y es más de lo que una demo necesita.
3. Diseño estático (imágenes/maqueta): más rápido, pero el dueño no puede "tocar" el botón de pago ni el QR, que es lo que vende.

## Decisiones (de Claude, corregibles)
- Los cambios hechos en la demo se guardan solo en el navegador de quien la abre (localStorage) y hay un botón para reiniciarla.
- Los videos de ejercicios aún no existen: se muestra una figura animada de ejemplo y el texto "aquí irá tu video".
- Fechas de ejemplo calculadas a partir de hoy, para que la demo siempre se vea actual.
- Textos en español de Perú, montos en soles.
