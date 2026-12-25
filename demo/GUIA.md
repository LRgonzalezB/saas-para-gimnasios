# Guía de manejo de la demo

La demo son 4 archivos. Ábrelos con cualquier editor (por ejemplo VS Code) y para verla abre `index.html` en el navegador.

| Archivo | Qué tiene | ¿Lo tocarás seguido? |
|---|---|---|
| `datos.js` | Nombre del gym, precio, clientes, rutinas, ejercicios y gimnasios de ejemplo | **Sí**: casi todo lo que quieras cambiar está aquí |
| `estilos.css` | Colores, tamaños y tipografía | A veces: los colores están arriba del todo, en `:root` |
| `index.html` | El esqueleto: cabecera, pestañas y barra de abajo | Poco |
| `app.js` | La lógica (días que quedan, pagos, QR, filtros) | Poco: está dividido en 7 bloques con títulos en mayúsculas |

## Cambios típicos

- **Cambiar el nombre del gym o el precio:** `datos.js` → `GYM`.
- **Cambiar el color principal:** `estilos.css` → `--marca: #e8452c;` (pon otro color en formato `#rrggbb`).
- **Agregar un cliente de ejemplo:** `datos.js` → copia una línea de `CLIENTES`, cambia el `id` (que no se repita), el nombre y `venceEnDias` (negativo = vencido).
- **Agregar un ejercicio:** `datos.js` → `EJERCICIOS`. Copia uno, cámbiale la clave (por ejemplo `peso_muerto`), el nombre y los pasos.
- **Agregar una rutina:** `datos.js` → `RUTINAS`. En `equipo` pon lo que hace falta (`"barra"`, `"mancuernas"`, `"maquinas"`, `"pesas rusas"`); si el gym no lo tiene, la rutina no se muestra.
- **Cambiar qué rutina tiene el cliente de la demo:** `RUTINA_DEL_CLIENTE`.

Después de guardar un archivo, recarga la página. Si algo se ve raro, pulsa **Reiniciar demo** abajo del todo: borra lo que hayas tocado en la demo y vuelve a los datos de `datos.js`.

## Cómo enseñársela al dueño (10 minutos)

1. **Vista Dueño:** enséñale los vencidos y cuánto le deben. Pulsa "Pagó hoy" en uno y que vea cómo pasa a "Al día". Esto es lo que reemplaza su cuaderno.
2. **Vista Cliente → Entrada:** "Simular escaneo". Explícale que el QR va pegado en la puerta y que el cliente ve en verde o rojo si puede entrar.
3. **Vista Cliente → Inicio y Rutinas:** el entrenamiento del día y cómo se hace cada ejercicio, para cuando él no está.
4. Pregúntale qué le sobra y qué le falta. Apunta sus palabras exactas.

La vista **Super admin** es para ti; no hace falta enseñársela.

## Lo que la demo NO hace (todavía)

- No guarda nada en un servidor: cada móvil ve sus propios cambios.
- No hay usuarios ni contraseñas.
- Los videos son figuras de ejemplo.
- El ranking y el asistente IA están anotados como "próximamente".
