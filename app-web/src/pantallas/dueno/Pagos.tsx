// Pagos del dueño: quién debe, quién vence pronto y quién está al día.
// Con "Pagó hoy" se registra la mensualidad y con "Dar de baja" se saca de la
// lista a quien se fue. Cambia aquí sus textos.

import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton } from '../../componentes/Boton';
import { Cargando } from '../../componentes/Cargando';
import { CerrarSesion } from '../../componentes/CerrarSesion';
import { Mensaje } from '../../componentes/Mensaje';
import { Pantalla } from '../../componentes/Pantalla';
import { useApp } from '../../datos/ContextoApp';
import { useCargar } from '../../datos/useCargar';
import { agruparClientes, deudaTotal } from '../../dominio/membresia';
import type { Cliente, Pago } from '../../dominio/tipos';
import { colores, letras } from '../../tema';
import { Buscador } from './Buscador';
import { Encabezado } from './Encabezado';
import { FilaCliente } from './FilaCliente';
import { type Grupo, Grupos } from './Grupos';
import { type DatosPagos, usePagos } from './usePagos';

// Para buscar sin importar mayúsculas ni tildes.
const sencillo = (texto: string) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export default function Pagos() {
  const { repo, hoy } = useApp();
  const router = useRouter();
  const pedir = useCallback(async (): Promise<DatosPagos> => {
    const [clientes, gimnasio, pagosDeHoy] = await Promise.all([
      repo.clientesDelGym(),
      repo.miGimnasio(),
      repo.pagos(hoy(), hoy()),
    ]);
    return { clientes, gimnasio, pagosDeHoy };
  }, [repo, hoy]);
  const { datos, error, setDatos } = useCargar(pedir);
  const [grupo, setGrupo] = useState<Grupo>('vencidos');
  const [busqueda, setBusqueda] = useState('');
  const acciones = usePagos(setDatos);

  function elegirGrupo(nuevo: Grupo) {
    setBusqueda('');
    setGrupo(nuevo);
  }

  if (!datos && !error) return <Cargando />;

  if (!datos) {
    return (
      <Pantalla>
        <Mensaje tipo="error" texto={error} />
        <CerrarSesion />
      </Pantalla>
    );
  }

  const { clientes, gimnasio, pagosDeHoy } = datos;
  const grupos = agruparClientes(clientes, hoy());

  // El pago de hoy de cada cliente (la lista viene con el más nuevo primero) y
  // cuándo vencía antes de pagar.
  const pagoDe = new Map<string, Pago>();
  const venciaAntes = new Map<string, string>();
  for (const pago of pagosDeHoy.filter((p) => !p.anulado)) {
    if (!pagoDe.has(pago.clienteId)) pagoDe.set(pago.clienteId, pago);
    venciaAntes.set(pago.clienteId, pago.venceAntes);
  }

  // Quien pagó hoy se queda además en la lista donde estaba, para poder deshacer.
  const venceEfectivo = (c: Cliente) => venciaAntes.get(c.id) ?? c.vence;
  const comoEstaban = agruparClientes(
    clientes.map((c) => ({ ...c, vence: venceEfectivo(c) })),
    hoy(),
  );
  const delGrupo = new Set([...comoEstaban[grupo], ...grupos[grupo]].map((c) => c.id));
  const buscado = sencillo(busqueda);
  // Los más atrasados primero. Al buscar se miran los tres grupos.
  const visibles = clientes
    .filter((c) => (buscado ? sencillo(c.nombre).includes(buscado) : delGrupo.has(c.id)))
    .sort((a, b) => venceEfectivo(a).localeCompare(venceEfectivo(b)));

  // "Nuevo cliente" y los errores: fijos abajo para que se vean siempre.
  const barra = (
    <>
      {acciones.error !== '' && <Mensaje tipo="error" texto={acciones.error} />}
      <Boton texto="Nuevo cliente" onPress={() => router.push('/dueno/nuevo-cliente')} />
    </>
  );

  return (
    <Pantalla barra={barra}>
      {error !== '' && <Mensaje tipo="error" texto={error} />}
      <Encabezado
        gimnasio={gimnasio.nombre}
        deuda={deudaTotal(clientes, hoy(), gimnasio.mensualidad)}
        hoy={hoy()}
        onVerPagos={() => router.push('/dueno/pagos')}
      />
      <Grupos grupos={grupos} elegido={buscado ? null : grupo} onElegir={elegirGrupo} />
      <Buscador valor={busqueda} onCambiar={setBusqueda} />
      <View>
        {visibles.map((cliente) => (
          <FilaCliente
            key={cliente.id}
            cliente={cliente}
            hoy={hoy()}
            ocupado={acciones.ocupado}
            pagoDeHoy={pagoDe.get(cliente.id)}
            onPagar={() => void acciones.pagar(cliente)}
            onDeshacer={(pago) => void acciones.deshacer(pago)}
            onDarDeBaja={() => void acciones.darDeBaja(cliente)}
          />
        ))}
      </View>
      {visibles.length === 0 && (
        <Text style={estilos.vacio}>
          {buscado ? 'No hay nadie con ese nombre' : 'No hay nadie en este grupo'}
        </Text>
      )}
      <Boton
        texto="QR de la entrada"
        variante="secundario"
        onPress={() => router.push('/dueno/qr')}
      />
      <CerrarSesion />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  vacio: { fontFamily: letras.normal, fontSize: 16, color: colores.suave },
});
