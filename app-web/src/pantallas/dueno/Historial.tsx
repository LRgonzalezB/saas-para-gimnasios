// Historial de pagos del dueño: cuánto cobró en un mes y quién le pagó.
// Se puede mirar el mes actual y los 5 anteriores. Cambia aquí sus textos.

import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { VolverAPagos } from '../../componentes/VolverAPagos';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { soles } from '../../dominio/dinero';
import { diaYMes, mesDe, nombreMes, sumarDias } from '../../dominio/fechas';
import type { FechaISO } from '../../dominio/tipos';
import { colores, espacio, letras, radio } from '../../tema';

const CUANTOS_MESES = 6;

// Los meses ('YYYY-MM') que se pueden elegir: del más antiguo al de hoy.
function ultimosMeses(hoy: FechaISO): string[] {
  const meses = [mesDe(hoy)];
  while (meses.length < CUANTOS_MESES) {
    // El día antes del 1 cae en el mes anterior.
    meses.unshift(mesDe(sumarDias(`${meses[0]}-01`, -1)));
  }
  return meses;
}

// El primer y el último día de un mes.
function limites(mes: string): [FechaISO, FechaISO] {
  const primero = `${mes}-01`;
  // Sumando 31 días al 1 siempre se cae en el mes siguiente.
  const primeroDelSiguiente = `${mesDe(sumarDias(primero, 31))}-01`;
  return [primero, sumarDias(primeroDelSiguiente, -1)];
}

const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

export default function Historial() {
  const { repo, hoy } = useApp();
  const [mes, setMes] = useState(() => mesDe(hoy()));
  const pedir = useCallback(async () => {
    const [pagos, gimnasio] = await Promise.all([repo.pagos(...limites(mes)), repo.miGimnasio()]);
    return { mes, pagos, gimnasio };
  }, [repo, mes]);
  const { datos, error } = useCargar(pedir);

  // Mientras llega el mes elegido no se enseña lo del anterior.
  const pagos = datos?.mes === mes ? datos.pagos.filter((p) => !p.anulado) : null;
  const total = pagos?.reduce((suma, p) => suma + p.monto, 0) ?? 0;
  const hojaUrl = datos?.gimnasio.hojaUrl;

  // El botón de la hoja: fijo abajo.
  const barra = hojaUrl ? (
    <>
      <Boton texto="Abrir en Google Sheets" onPress={() => void Linking.openURL(hojaUrl)} />
      <Text style={estilos.nota}>La hoja se actualiza sola con cada pago.</Text>
    </>
  ) : undefined;

  return (
    <Pantalla barra={barra}>
      <VolverAPagos flecha />
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      {pagos && (
        <View>
          <Text accessibilityRole="header" style={estilos.total}>{`Cobraste ${soles(total)}`}</Text>
          <Text style={estilos.cuantos}>
            {`${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'} en ${nombreMes(mes)}`}
          </Text>
        </View>
      )}
      <View style={estilos.meses}>
        {ultimosMeses(hoy()).map((opcion) => {
          const elegido = opcion === mes;
          const nombre = conMayuscula(nombreMes(opcion));
          return (
            <Pressable
              key={opcion}
              accessibilityRole="button"
              accessibilityLabel={nombre}
              accessibilityState={{ selected: elegido }}
              onPress={() => setMes(opcion)}
              style={[estilos.mes, elegido && estilos.mesElegido]}
            >
              <Text style={[estilos.nombreMes, elegido && estilos.nombreMesElegido]}>{nombre}</Text>
            </Pressable>
          );
        })}
      </View>
      {!pagos && !error && <Cargando />}
      {pagos && (
        <View>
          {pagos.map((pago) => (
            <View key={pago.id} style={estilos.fila}>
              <View style={estilos.quien}>
                <Text style={estilos.nombre}>{pago.nombreCliente}</Text>
                <Text style={estilos.fecha}>{diaYMes(pago.fecha)}</Text>
              </View>
              <Text style={estilos.monto}>{soles(pago.monto)}</Text>
            </View>
          ))}
        </View>
      )}
      {pagos?.length === 0 && <Text style={estilos.vacio}>Todavía no hay pagos este mes</Text>}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  total: { fontFamily: letras.titulo, fontSize: 44, color: colores.tinta },
  cuantos: { fontFamily: letras.normal, fontSize: 17, color: colores.suave },
  meses: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.chico },
  // Dos por fila.
  mes: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radio.boton,
    borderWidth: 2,
    borderColor: colores.linea,
    backgroundColor: colores.fondo,
  },
  mesElegido: { borderColor: colores.marca, backgroundColor: colores.marca },
  nombreMes: { fontFamily: letras.fuerte, fontSize: 17, color: colores.tinta },
  nombreMesElegido: { color: colores.fondo },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 68,
    borderBottomWidth: 1,
    borderColor: colores.linea,
  },
  quien: { flexShrink: 1 },
  nombre: { fontFamily: letras.fuerte, fontSize: 18, color: colores.tinta },
  fecha: { fontFamily: letras.normal, fontSize: 15, color: colores.suave },
  monto: { fontFamily: letras.titulo, fontSize: 26, color: colores.tinta },
  vacio: { fontFamily: letras.normal, fontSize: 16, color: colores.suave },
  nota: { fontFamily: letras.normal, fontSize: 15, color: colores.suave },
});
