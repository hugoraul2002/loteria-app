import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSalaEnVivo } from '../hooks/useSalaEnVivo'
import { useBaraja } from '../hooks/useBaraja'
import { usePresencia } from '../hooks/usePresencia'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { limpiarCodigo } from '../lib/preferencias'
import type { Jugador, ModoVictoria, Sala } from '../lib/database.types'
import { RequiereAdmin } from '../components/AdminLayout'
import QRSala from '../components/QRSala'
import BarraCarga from '../components/BarraCarga'
import PapelPicado from '../components/PapelPicado'
import JuegoAnfitrion from '../components/JuegoAnfitrion'
import GanadorAnfitrion from '../components/GanadorAnfitrion'
import ConfigRonda from '../components/ConfigRonda'
import { useReclamosFalsos } from '../hooks/useReclamosFalsos'
import { useCantor, type Cantor } from '../hooks/useCantor'
import { hablar, precargarAudios } from '../lib/audio'
import ControlesSonido from '../components/ControlesSonido'
import { useWakeLock } from '../lib/wakeLock'

export default function AnfitrionRuta() {
  return <RequiereAdmin>{(sesion) => <Anfitrion sesion={sesion} />}</RequiereAdmin>
}

function Anfitrion({ sesion }: { sesion: Session }) {
  const codigo = limpiarCodigo(useParams().codigo ?? '')
  const userId = sesion.user.id

  // Buscar la sala abierta con este código (solo si soy su anfitrión)
  const [salaId, setSalaId] = useState<number | null>(null)
  const [errorSala, setErrorSala] = useState<string | null>(null)
  useEffect(() => {
    let activo = true
    supabase
      .from('salas')
      .select('id')
      .eq('codigo', codigo)
      .eq('anfitrion_id', userId)
      .eq('cerrada', false)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!activo) return
        if (error) setErrorSala(mensajeError(error))
        else if (!data) setErrorSala(`No tienes ninguna sala abierta con el código ${codigo}.`)
        else setSalaId(data.id)
      })
    return () => {
      activo = false
    }
  }, [codigo, userId])

  const vivo = useSalaEnVivo(salaId, userId, 'anfitrion')
  const baraja = useBaraja(vivo.sala?.baraja_id ?? null)
  const enLinea = usePresencia(salaId ? codigo : null, { userId, nombre: 'Anfitrión', rol: 'anfitrion' })
  const cantor = useCantor()
  useWakeLock(!!vivo.sala && !vivo.sala.cerrada) // que la laptop de la TV no se apague

  // Precargar TODOS los audios grabados al abrir la sala (la siguiente carta es aleatoria)
  useEffect(() => {
    if (baraja.lista) void precargarAudios(baraja.personajes.map((p) => p.audio_path))
  }, [baraja.lista, baraja.personajes])

  // Anunciar al ganador en voz alta (solo cuando ocurre, no al recargar la pantalla)
  const ganadorId = vivo.sala?.ganador_jugador_id ?? null
  const ganadorAnunciado = useRef<number | null | undefined>(undefined)
  useEffect(() => {
    if (vivo.cargando) return
    if (ganadorAnunciado.current === undefined) {
      ganadorAnunciado.current = ganadorId
      return
    }
    if (ganadorId && ganadorId !== ganadorAnunciado.current && !cantor.silencio) {
      const nombre = vivo.jugadores.find((j) => j.id === ganadorId)?.nombre ?? ''
      hablar(`¡Lotería! Ganó ${nombre}`, cantor.voz)
    }
    ganadorAnunciado.current = ganadorId
  }, [ganadorId, vivo.cargando, vivo.jugadores, cantor.silencio, cantor.voz])

  const error = errorSala ?? vivo.error ?? baraja.error
  if (error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center text-xl">
        <p className="font-semibold text-rojo">{error}</p>
        <Link to="/admin" className="min-h-12 rounded-xl bg-rojo px-6 py-3 font-bold text-white moderna:boton-vivo">
          Ir a mis barajas
        </Link>
      </main>
    )
  }

  const { sala } = vivo
  if (!sala || vivo.cargando || !baraja.lista) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <BarraCarga avance={sala ? baraja.avance : 0} />
      </main>
    )
  }

  return (
    <main className="min-h-dvh">
      {!vivo.conectadoEstable && (
        <div className="fixed inset-x-0 top-0 z-50 bg-rojo py-2 text-center text-lg font-bold text-white moderna:velo moderna:bg-rojo/85">
          Reconectando…
        </div>
      )}
      <PapelPicado />
      {sala.estado === 'lobby' && (
        <Lobby
          sala={sala}
          jugadores={vivo.jugadores}
          enLinea={enLinea}
          totalCartas={baraja.personajes.length}
          cantor={cantor}
          recargar={vivo.recargar}
        />
      )}
      {(sala.estado === 'jugando' || sala.estado === 'pausa') && (
        <JuegoAnfitrion
          sala={sala}
          cartas={vivo.cartas}
          jugadores={vivo.jugadores}
          enLinea={enLinea}
          personajes={baraja.personajes}
          porId={baraja.porId}
          cantor={cantor}
          onCartaSacada={vivo.agregarCarta}
          recargar={vivo.recargar}
        />
      )}
      {sala.estado === 'terminada' && (
        <GanadorAnfitrion
          key={sala.ronda}
          sala={sala}
          jugadores={vivo.jugadores}
          cartas={vivo.cartas}
          personajes={baraja.personajes}
          porId={baraja.porId}
          recargar={vivo.recargar}
        />
      )}
      <AvisosReclamos salaId={sala.id} ronda={sala.ronda} jugadores={vivo.jugadores} />
    </main>
  )
}

function Lobby({
  sala,
  jugadores,
  enLinea,
  totalCartas,
  cantor,
  recargar,
}: {
  sala: Sala
  jugadores: Jugador[]
  enLinea: Set<string>
  totalCartas: number
  cantor: Cantor
  recargar: () => Promise<void>
}) {
  const navegar = useNavigate()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmarCierre, setConfirmarCierre] = useState(false)

  const n = sala.tamano_tabla
  const listos = jugadores.filter((j) => j.tabla && j.tabla.length === n * n).length

  async function configurar(tamano: number, modoFinal: ModoVictoria) {
    if (tamano === sala.tamano_tabla && modoFinal === sala.modo_victoria) return
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('configurar_ronda', {
      p_sala_id: sala.id,
      p_tamano: tamano,
      p_modo: modoFinal,
    })
    await recargar() // no depender solo del aviso de tiempo real
    setOcupado(false)
    if (err) setError(mensajeError(err))
  }

  async function comenzar() {
    if (!cantor.desbloqueado) cantor.desbloquear() // aprovechar el clic para permitir el audio
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('cambiar_estado', { p_sala_id: sala.id, p_estado: 'jugando' })
    await recargar()
    setOcupado(false)
    if (err) setError(mensajeError(err))
  }

  async function cerrar() {
    setOcupado(true)
    const { error: err } = await supabase.rpc('cerrar_sala', { p_sala_id: sala.id })
    setOcupado(false)
    if (err) return setError(mensajeError(err))
    navegar('/admin')
  }

  return (
    <div className="grid gap-6 p-[2vw] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Código y QR */}
      <section className="flex flex-col items-center gap-[2vh] rounded-3xl border-4 border-tinta bg-white p-[2vw] text-center moderna:glass moderna:anim-entrada moderna:rounded-[2.5rem]">
        <p className="text-[clamp(1.2rem,2.2vw,2rem)] font-bold">Entra desde tu teléfono con el código</p>
        <p className="font-mono text-[clamp(4rem,11vw,10rem)] leading-none font-black tracking-[0.15em] text-rojo moderna:texto-degradado moderna:font-sans moderna:font-extrabold">
          {sala.codigo}
        </p>
        <QRSala codigo={sala.codigo} />
      </section>

      {/* Jugadores y configuración */}
      <section className="flex flex-col gap-5">
        <div className="rounded-3xl border-4 border-tinta bg-white p-5 moderna:glass moderna:anim-entrada moderna:rounded-[2rem]">
          <h2 className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-cartel text-[clamp(1.6rem,2.6vw,2.6rem)] text-rojo moderna:text-tinta">Jugadores</span>
            <span className="text-xl font-bold">
              {jugadores.length} en la sala · {listos} con tabla
            </span>
          </h2>
          {jugadores.length === 0 ? (
            <p className="py-6 text-center text-xl text-tinta/60">Esperando a la familia… 📱</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3">
              {jugadores.map((j) => {
                const conectado = enLinea.has(j.user_id)
                const conTabla = !!j.tabla && j.tabla.length === n * n
                return (
                  <li
                    key={j.id}
                    className="flex items-center gap-3 rounded-xl bg-papel px-3 py-2 text-[clamp(1rem,1.6vw,1.5rem)] moderna:glass-suave moderna:anim-entrada moderna:rounded-2xl"
                  >
                    <span
                      className={`h-4 w-4 shrink-0 rounded-full ${conectado ? 'bg-verde moderna:shadow-[0_0_0_4px_rgb(16_185_129/0.2)]' : 'bg-tinta/25'}`}
                      title={conectado ? 'Conectado' : 'Desconectado'}
                    />
                    <span className="min-w-0 flex-1 truncate font-bold">{j.nombre}</span>
                    <span className="shrink-0" title={conTabla ? 'Ya eligió tabla' : 'Eligiendo tabla'}>
                      {conTabla ? '✅' : '🤔'}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-4 rounded-3xl border-4 border-tinta bg-white p-5 moderna:glass moderna:anim-entrada moderna:rounded-[2rem]">
          <ConfigRonda
            tamano={n}
            modo={sala.modo_victoria}
            totalCartas={totalCartas}
            disabled={ocupado}
            onCambiar={configurar}
          />
          {listos > 0 && (
            <p className="-mt-2 text-sm text-tinta/60">Si cambias el tamaño, todos vuelven a elegir tabla.</p>
          )}

          <div>
            <p className="mb-2 text-lg font-bold">Sonido del cantor</p>
            <ControlesSonido cantor={cantor} />
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t-2 border-tinta/10 pt-4 moderna:border-t moderna:linea-vidrio">
            <button
              onClick={comenzar}
              disabled={ocupado || listos === 0}
              className="min-h-16 flex-1 rounded-2xl bg-rojo px-6 text-3xl font-extrabold text-white shadow-lg disabled:opacity-40 moderna:boton-vivo"
            >
              ¡Comenzar!
            </button>
            {listos === 0 && (
              <p className="w-full text-tinta/70">Para comenzar, al menos un jugador debe elegir su tabla.</p>
            )}
            {listos > 0 && listos < jugadores.length && (
              <p className="w-full text-tinta/70">
                {jugadores.length - listos} todavía están eligiendo; si comienzas, el servidor les dará una tabla
                cuando salga la primera carta.
              </p>
            )}
            {confirmarCierre ? (
              <span className="flex items-center gap-2">
                <span className="font-semibold">¿Cerrar la sala?</span>
                <button
                  onClick={cerrar}
                  disabled={ocupado}
                  className="min-h-12 rounded-xl bg-rojo px-4 font-bold text-white moderna:boton-vivo"
                >
                  Sí, cerrar
                </button>
                <button onClick={() => setConfirmarCierre(false)} className="min-h-12 px-2 underline">
                  No
                </button>
              </span>
            ) : (
              <button
                onClick={() => setConfirmarCierre(true)}
                className="min-h-12 rounded-xl px-3 font-semibold text-rojo underline"
              >
                Cerrar sala
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

/** Aviso pequeño y temporal en la TV cuando alguien grita lotería sin tenerla. */
function AvisosReclamos({ salaId, ronda, jugadores }: { salaId: number; ronda: number; jugadores: Jugador[] }) {
  const avisos = useReclamosFalsos(salaId, ronda, jugadores)
  if (avisos.length === 0) return null
  return (
    <div className="pointer-events-none fixed top-14 right-4 z-50 flex flex-col items-end gap-2" aria-live="polite">
      {avisos.map((a) => (
        <p
          key={a.id}
          className="anim-aviso rounded-2xl border-4 border-tinta bg-mostaza px-5 py-3 text-[clamp(1.1rem,1.8vw,1.8rem)] font-bold shadow-xl moderna:glass-fuerte moderna:rounded-3xl moderna:outline-2 moderna:outline-mostaza/70"
        >
          📢 {a.nombre} gritó lotería… <span className="text-rojo">¡pero no!</span> 🙈
        </p>
      ))}
    </div>
  )
}
