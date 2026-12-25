// Un gimnasio en la lista del super admin: estado del pago, botones, equipo y
// la dirección de su hoja de Google con los pagos.
// Cambia aquí sus textos o los nombres del equipo.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Campo } from '../../componentes/Campo';
import { soles } from '../../dominio/dinero';
import type { Equipo, Gimnasio } from '../../dominio/tipos';
import { colores, espacio, letras, radio, tamano } from '../../tema';
import type { Cambios } from './useAccionesGimnasio';

// El equipo que puede tener un gym, en el orden en que se muestra.
const EQUIPOS: { equipo: Equipo; nombre: string }[] = [
  { equipo: 'barra', nombre: 'barra' },
  { equipo: 'mancuernas', nombre: 'mancuernas' },
  { equipo: 'maquinas', nombre: 'máquinas' },
  { equipo: 'pesas rusas', nombre: 'pesas rusas' },
];

type Props = {
  gimnasio: Gimnasio;
  ocupado: boolean; // se está guardando algo: los botones se apagan
  onCambiar: (cambios: Cambios) => void;
};

function etiquetaDe({ activo, pagadoMes }: Gimnasio) {
  if (!activo) return { texto: 'Suspendido', color: colores.suave };
  if (pagadoMes) return { texto: 'Pagado', color: colores.ok };
  return { texto: 'Debe', color: colores.mal };
}

export function TarjetaGimnasio({ gimnasio, ocupado, onCambiar }: Props) {
  // Suspender deja a todo un gym sin la app, por eso se confirma antes.
  const [confirmando, setConfirmando] = useState(false);
  const { id, nombre, mensualidad, cuotaSaas, pagadoMes, activo } = gimnasio;
  const etiqueta = etiquetaDe(gimnasio);

  function suspender() {
    setConfirmando(false);
    onCambiar({ activo: false });
  }

  return (
    <View testID={`gimnasio-${id}`} style={estilos.tarjeta}>
      <Text style={estilos.nombre}>{nombre}</Text>
      <Text style={[estilos.etiqueta, { backgroundColor: etiqueta.color }]}>{etiqueta.texto}</Text>
      <Text style={estilos.detalle}>
        Te paga {soles(cuotaSaas)} al mes · cobra {soles(mensualidad)} a cada
        cliente
      </Text>

      {activo && !pagadoMes && (
        <Boton
          texto="Marcar pagado"
          onPress={() => onCambiar({ pagadoMes: true })}
          deshabilitado={ocupado}
        />
      )}
      {/* Por si se marcó pagado por error. Cada mes "pagado" vuelve solo a "Debe". */}
      {activo && pagadoMes && (
        <Boton
          texto="Quitar pagado"
          variante="secundario"
          onPress={() => onCambiar({ pagadoMes: false })}
          deshabilitado={ocupado}
        />
      )}
      {!activo && (
        <Boton
          texto="Reactivar"
          variante="secundario"
          onPress={() => onCambiar({ activo: true })}
          deshabilitado={ocupado}
        />
      )}
      {activo && !confirmando && (
        <Boton
          texto="Suspender"
          variante="secundario"
          onPress={() => setConfirmando(true)}
          deshabilitado={ocupado}
        />
      )}
      {activo && confirmando && (
        <>
          <Text style={estilos.pregunta}>
            Su dueño y sus clientes no podrán usar la app. ¿Suspender?
          </Text>
          <Boton texto="Sí, suspender" onPress={suspender} deshabilitado={ocupado} />
          <Boton texto="Cancelar" variante="secundario" onPress={() => setConfirmando(false)} />
        </>
      )}

      <Equipos gimnasio={gimnasio} ocupado={ocupado} onCambiar={onCambiar} />
      <Hoja gimnasio={gimnasio} ocupado={ocupado} onCambiar={onCambiar} />
    </View>
  );
}

// Los botones de equipo: al tocar uno se pone o se quita.
function Equipos({ gimnasio, ocupado, onCambiar }: Props) {
  function alternar(equipo: Equipo) {
    const actual = gimnasio.equipo;
    const nuevo = actual.includes(equipo)
      ? actual.filter((e) => e !== equipo)
      : [...actual, equipo];
    onCambiar({ equipo: nuevo });
  }

  return (
    <>
      <Text style={estilos.detalle}>Equipo que tiene (decide qué rutinas ven sus clientes):</Text>
      <View style={estilos.equipos}>
        {EQUIPOS.map(({ equipo, nombre }) => {
          const tiene = gimnasio.equipo.includes(equipo);
          return (
            <Pressable
              key={equipo}
              accessibilityRole="checkbox"
              accessibilityLabel={nombre}
              aria-checked={tiene}
              disabled={ocupado}
              onPress={() => alternar(equipo)}
              style={[estilos.equipo, tiene && estilos.elegido]}
            >
              <Text style={[estilos.textoEquipo, tiene && estilos.textoElegido]}>{nombre}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

// La dirección de la hoja de Google (ver CONFIGURAR-GOOGLE-SHEETS.md).
// Vacía y guardada = el gym ya no tiene hoja.
function Hoja({ gimnasio, ocupado, onCambiar }: Props) {
  const guardada = gimnasio.hojaUrl ?? '';
  const [texto, setTexto] = useState(guardada);
  // Cuando se guarda (o cambia la lista), la casilla muestra lo guardado.
  useEffect(() => setTexto(guardada), [guardada]);

  return (
    <>
      <Campo
        etiqueta="Dirección de la hoja de Google"
        valor={texto}
        onCambiar={setTexto}
        tipo="url"
      />
      {texto.trim() !== guardada && (
        <Boton
          texto="Guardar hoja"
          variante="secundario"
          onPress={() => onCambiar({ hojaUrl: texto })}
          deshabilitado={ocupado}
        />
      )}
    </>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    padding: espacio.medio,
    gap: espacio.chico,
    borderRadius: radio.tarjeta,
    backgroundColor: colores.panel,
  },
  nombre: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  etiqueta: {
    alignSelf: 'flex-start',
    paddingHorizontal: espacio.chico,
    paddingVertical: 4,
    borderRadius: radio.boton,
    fontFamily: letras.fuerte,
    fontSize: tamano.chico,
    color: colores.fondo,
  },
  detalle: { fontFamily: letras.normal, fontSize: tamano.chico, color: colores.suave },
  pregunta: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  equipos: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.chico },
  equipo: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: espacio.medio,
    borderWidth: 2,
    borderColor: colores.marca,
    borderRadius: radio.boton,
    backgroundColor: colores.fondo,
  },
  elegido: { backgroundColor: colores.marca },
  textoEquipo: { fontFamily: letras.fuerte, fontSize: tamano.chico, color: colores.marca },
  textoElegido: { color: colores.fondo },
});
