-- Catálogo inicial: los 11 ejercicios y las 4 rutinas de la demo
-- (los mismos de app-web/src/datos/datosDemo.ts). Supabase lo carga con
-- "supabase db reset"; también se puede pegar en el editor SQL.
-- Para agregar o cambiar ejercicios, edítalos aquí o en el panel de Supabase.
-- Si un ejercicio ya existe, no se toca ("on conflict do nothing").

-- ---------- ejercicios ----------
insert into ejercicios (id, nombre, pasos, video_url) values
  ('sentadilla', 'Sentadilla con barra', array[
    'Barra apoyada en la parte alta de la espalda.',
    'Pies al ancho de hombros, puntas un poco hacia afuera.',
    'Baja como si te sentaras, rodillas en la dirección de los pies.',
    'Sube empujando el suelo, espalda recta.'
  ], null),
  ('prensa', 'Prensa de piernas', array[
    'Espalda pegada al respaldo.',
    'Baja hasta que las rodillas formen 90°.',
    'Empuja sin bloquear las rodillas arriba.'
  ], null),
  ('zancadas', 'Zancadas con mancuernas', array[
    'Un paso largo hacia adelante.',
    'Baja la rodilla de atrás casi hasta el suelo.',
    'Vuelve empujando con la pierna de adelante.'
  ], null),
  ('flexiones', 'Flexiones de pecho', array[
    'Manos un poco más abiertas que los hombros.',
    'Cuerpo recto de cabeza a talones.',
    'Baja el pecho casi al suelo y sube.'
  ], null),
  ('fondos', 'Fondos en banco', array[
    'Manos en el borde del banco, piernas estiradas.',
    'Baja doblando los codos hacia atrás.',
    'Sube estirando los brazos.'
  ], null),
  ('dominadas', 'Dominadas asistidas', array[
    'Agarra la barra con las palmas hacia adelante.',
    'Sube llevando el pecho a la barra.',
    'Baja despacio, controlando.'
  ], null),
  ('remo', 'Remo con mancuerna', array[
    'Rodilla y mano apoyadas en el banco.',
    'Tira de la mancuerna hacia la cadera.',
    'Baja despacio sin girar el tronco.'
  ], null),
  ('press', 'Press de banca', array[
    'Ojos debajo de la barra, pies firmes en el suelo.',
    'Baja la barra al centro del pecho.',
    'Empuja hacia arriba sin rebotar.'
  ], null),
  ('swing', 'Swing con pesa rusa', array[
    'Pesa entre las piernas, cadera hacia atrás.',
    'Empuja la cadera adelante con fuerza.',
    'La pesa sube hasta el pecho por la inercia, no por los brazos.'
  ], null),
  ('gobletKb', 'Sentadilla goblet con pesa rusa', array[
    'Pesa rusa pegada al pecho.',
    'Baja manteniendo el pecho arriba.',
    'Sube empujando con los talones.'
  ], null),
  ('burpees', 'Burpees', array[
    'Baja a cuclillas y apoya las manos.',
    'Salta con los pies atrás a posición de plancha.',
    'Vuelve y salta hacia arriba.'
  ], null)
on conflict (id) do nothing;

-- ---------- rutinas ----------
-- En "dias" cada ejercicio se nombra por su id de la tabla ejercicios, y
-- "dia_semana" es el día real en que toca: 0 = lunes … 6 = domingo.
insert into rutinas (id, nombre, objetivo, nivel, entrenador, equipo, dias) values
  ('hip-ini', 'Hipertrofia para empezar', 'Hipertrofia', 'Principiante', 'Entrenador de hipertrofia', array['barra', 'mancuernas', 'maquinas'],
  '[
    {"nombre":"Lunes · Piernas","dia_semana":0,"ejercicios":[{"ejercicio_id":"sentadilla","series":"4 × 10"},{"ejercicio_id":"prensa","series":"3 × 12"},{"ejercicio_id":"zancadas","series":"3 × 10 por pierna"}]},
    {"nombre":"Miércoles · Empuje","dia_semana":2,"ejercicios":[{"ejercicio_id":"press","series":"4 × 10"},{"ejercicio_id":"fondos","series":"3 × 12"},{"ejercicio_id":"flexiones","series":"3 × al fallo"}]},
    {"nombre":"Viernes · Tirón","dia_semana":4,"ejercicios":[{"ejercicio_id":"dominadas","series":"4 × 8"},{"ejercicio_id":"remo","series":"3 × 12 por brazo"}]}
  ]'),
  ('cal-ini', 'Calistenia desde cero', 'Fuerza con tu peso', 'Principiante', 'Entrenador de calistenia', '{}'::text[],
  '[
    {"nombre":"Lunes · Cuerpo completo","dia_semana":0,"ejercicios":[{"ejercicio_id":"flexiones","series":"4 × 8"},{"ejercicio_id":"zancadas","series":"3 × 10"},{"ejercicio_id":"fondos","series":"3 × 10"}]},
    {"nombre":"Jueves · Cuerpo completo","dia_semana":3,"ejercicios":[{"ejercicio_id":"dominadas","series":"4 × 5"},{"ejercicio_id":"burpees","series":"3 × 10"}]}
  ]'),
  ('kb-quema', 'Pesa rusa para bajar de peso', 'Bajar de peso', 'Intermedio', 'Por confirmar', array['pesas rusas'],
  '[
    {"nombre":"Martes · Circuito","dia_semana":1,"ejercicios":[{"ejercicio_id":"swing","series":"5 × 15"},{"ejercicio_id":"gobletKb","series":"4 × 12"},{"ejercicio_id":"burpees","series":"4 × 10"}]},
    {"nombre":"Sábado · Circuito","dia_semana":5,"ejercicios":[{"ejercicio_id":"swing","series":"6 × 12"},{"ejercicio_id":"gobletKb","series":"4 × 15"}]}
  ]'),
  ('hip-int', 'Hipertrofia intermedia', 'Hipertrofia', 'Intermedio', 'Entrenador de hipertrofia', array['barra', 'mancuernas'],
  '[
    {"nombre":"Lunes · Piernas","dia_semana":0,"ejercicios":[{"ejercicio_id":"sentadilla","series":"5 × 6"},{"ejercicio_id":"zancadas","series":"4 × 10"}]},
    {"nombre":"Jueves · Torso","dia_semana":3,"ejercicios":[{"ejercicio_id":"press","series":"5 × 6"},{"ejercicio_id":"remo","series":"4 × 10"},{"ejercicio_id":"dominadas","series":"4 × 6"}]}
  ]')
on conflict (id) do nothing;
