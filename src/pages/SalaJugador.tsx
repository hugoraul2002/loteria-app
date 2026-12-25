import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useSesionAnonima } from '../hooks/useSesion'
import { useSalaEnVivo } from '../hooks/useSalaEnVivo'
import { useBaraja } from '../hooks/useBaraja'
import { usePresencia } from '../hooks/usePresencia'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { limpiarCodigo, ultimoNombre } from '../lib/preferencias'
import { useWakeLock } from '../lib/wakeLock'
import ElegirTabla from '../components/ElegirTabla'
import Tabla from '../components/Tabla'
import JuegoJugador from '../components/JuegoJugador'
import BotonLoteria from '../components/BotonLoteria'
import GanadorJugador from '../components/GanadorJugador'
import BarraCarga from '../components/BarraCarga'
import PapelPicado from '../components/PapelPicado'

export default function SalaJugador() {
  const codigo = limpiarCodigo(useParams().codigo ?? '')
  const nombreGuardado = ultimoNombre()
  const sesion = useSesionAnonima()
  const userId = sesion.estado === 'lista' ? sesion.sesion.user.id : null

  // 1. Entrar (o reconectar) a la sala: unirse_sala devuelve el mismo jugador si ya existía.
  const [salaId, setSalaId] = useState<number | null>(null)
  const [errorEntrada, setErrorEntrada] = useState<string | null>(null)
  useEffect(() => {
    if (!userId || !nombreGuardado || codigo.length !== 4) return
    let activo = true
    supabase.rpc('unirse_sala', { p_codigo: codigo, p_nombre: nombreGuardado }).then(({ data, error }) => {
      if (!activo) return
      if (error || !data) setErrorEntrada(mensajeError(error))
      else setSalaId(data.sala_id)
    })
    return () => {
      activo = false
    }
  }, [userId, codigo, nombreGuardado])

  // 2. Estado en vivo, cartas de la baraja y presencia
  const vivo = useSalaEnVivo(salaId, userId)
  const { sala, miJugador, jugadores, cartas, recargar } = vivo
  const baraja = useBaraja(sala?.baraja_id ?? null)
  usePresencia(salaId ? codigo : null, userId ? { userId, nombre: miJugador?.nombre ?? nombreGuardado ?? '', rol: 'jugador' } : null)

  const [cambiandoTabla, setCambiandoTabla] = useState(false)

  // 3. Llegó tarde (ya salieron cartas) y no tiene tabla: el servidor le asigna una.
  const asignando = useRef(false)
  const tabla = miJugador?.tabla ?? null
  const enJuego = sala?.estado === 'jugando' || sala?.estado === 'pausa'
  // Pantalla encendida mientras está en la sala abierta (lobby, juego o esperando otra ronda)
  useWakeLock(!!sala && !sala.cerrada)
  useEffect(() => {
    if (!salaId || !enJuego || tabla || cartas.length === 0 || asignando.current) return
    asignando.current = true
    supabase.rpc('elegir_tabla', { p_sala_id: salaId, p_tabla: [] }).then(({ error }) => {
      asignando.current = false
      if (error) setErrorEntrada(mensajeError(error))
      else void recargar()
    })
  }, [salaId, enJuego, tabla, cartas.length, recargar])

  if (codigo.length !== 4) return <Navigate to="/" replace />
  if (!nombreGuardado) return <Navigate to={`/?c=${codigo}`} replace />

  if (errorEntrada || vivo.error || sesion.estado === 'error') {
    return (
      <Aviso titulo="¡Ups!" reintentar>
        <p>{errorEntrada ?? vivo.error ?? (sesion.estado === 'error' ? sesion.mensaje : '')}</p>
      </Aviso>
    )
  }

  if (sala?.cerrada) {
    return (
      <Aviso titulo="Se acabó la lotería">
        <p>El anfitrión cerró la sala. ¡Gracias por jugar!</p>
      </Aviso>
    )
  }

  if (!sala || vivo.cargando || !baraja.lista) {
    return (
      <main className="min-h-dvh">
        <PapelPicado />
        <BarraCarga avance={sala ? baraja.avance : 0} texto={sala ? 'Cargando cartas…' : 'Entrando a la sala…'} />
      </main>
    )
  }

  const tablaValida = tabla && tabla.length === sala.tamano_tabla ** 2 ? tabla : null

  return (
    <main className={`min-h-dvh ${enJuego && tablaValida ? 'pb-36' : 'pb-10'}`}>
      {!vivo.conectadoEstable && (
        <div className="sticky top-0 z-50 bg-rojo px-4 py-2 text-center font-bold text-white moderna:velo moderna:bg-rojo/85" role="status">
          Reconectando…
        </div>
      )}
      <PapelPicado />
      <header className="mx-auto flex max-w-lg items-center justify-between gap-2 px-4 pt-2">
        <div>
          <p className="text-sm text-tinta/60">Sala</p>
          <p className="font-mono text-2xl font-bold tracking-widest">{sala.codigo}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-tinta/60">Jugando como</p>
          <p className="text-xl font-extrabold">{miJugador?.nombre ?? nombreGuardado}</p>
        </div>
      </header>

      <div className="mx-auto flex max-w-lg flex-col gap-4 px-4 pt-3">
        {sala.estado === 'lobby' && (
          <>
            {!tablaValida || cambiandoTabla ? (
              <ElegirTabla
                salaId={sala.id}
                tamano={sala.tamano_tabla}
                ronda={sala.ronda}
                porId={baraja.porId}
                onElegida={() => {
                  setCambiandoTabla(false)
                  void vivo.recargar()
                }}
                onCancelar={tablaValida ? () => setCambiandoTabla(false) : undefined}
              />
            ) : (
              <>
                <p className="rounded-xl bg-verde px-4 py-3 text-center text-lg font-bold text-white moderna:boton-vivo moderna:anim-entrada moderna:rounded-2xl">
                  ✅ ¡Lista tu tabla! Esperando a que empiece el juego…
                </p>
                <Tabla tabla={tablaValida} porId={baraja.porId} />
                <button
                  onClick={() => setCambiandoTabla(true)}
                  className="min-h-12 rounded-xl border-2 border-tinta bg-white font-bold moderna:glass-boton moderna:rounded-2xl"
                >
                  🔀 Cambiar de tabla
                </button>
              </>
            )}
            <ListaJugadores nombres={jugadores.map((j) => j.nombre)} />
          </>
        )}

        {enJuego && (
          <>
            {tablaValida ? (
              <JuegoJugador
                key={sala.ronda}
                sala={sala}
                cartas={cartas}
                tabla={tablaValida}
                marcasServidor={miJugador?.marcas ?? []}
                porId={baraja.porId}
              />
            ) : cartas.length === 0 ? (
              <ElegirTabla
                salaId={sala.id}
                tamano={sala.tamano_tabla}
                ronda={sala.ronda}
                porId={baraja.porId}
                onElegida={() => void vivo.recargar()}
              />
            ) : (
              <p className="text-center text-lg font-semibold">Llegaste tarde: te estamos dando una tabla…</p>
            )}
          </>
        )}

        {sala.estado === 'terminada' && (
          <GanadorJugador
            key={sala.ronda}
            sala={sala}
            jugadores={jugadores}
            miJugador={miJugador}
            cartas={cartas}
            porId={baraja.porId}
          />
        )}
      </div>
      {enJuego && tablaValida && <BotonLoteria salaId={sala.id} recargar={recargar} />}
    </main>
  )
}

function ListaJugadores({ nombres }: { nombres: string[] }) {
  return (
    <section className="rounded-2xl border-2 border-tinta/20 bg-white/70 p-4 moderna:glass moderna:anim-entrada moderna:rounded-3xl">
      <h3 className="mb-2 font-bold">En la sala ({nombres.length})</h3>
      <ul className="flex flex-wrap gap-2">
        {nombres.map((n, i) => (
          <li key={`${n}-${i}`} className="rounded-full bg-papel px-3 py-1 font-semibold moderna:glass-suave">
            {n}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Aviso({ titulo, reintentar, children }: { titulo: string; reintentar?: boolean; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh">
      <PapelPicado />
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 py-10 text-center text-lg">
        <h1 className="font-cartel text-4xl text-rojo moderna:texto-degradado moderna:pb-1">{titulo}</h1>
        {children}
        {reintentar && (
          <button
            onClick={() => window.location.reload()}
            className="min-h-14 rounded-xl bg-verde px-6 py-3 text-xl font-bold text-white moderna:boton-vivo"
          >
            🔄 Reintentar
          </button>
        )}
        <Link to="/" className="min-h-12 rounded-xl bg-rojo px-6 py-3 font-bold text-white moderna:boton-vivo">
          Volver al inicio
        </Link>
      </div>
    </main>
  )
}
