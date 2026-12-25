import { useCallback, useEffect, useRef, useState } from 'react'
import type { CartaCantada, Jugador, Personaje, Sala } from '../lib/database.types'
import { supabase, urlPublica } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { INTERVALO_MAX, INTERVALO_MIN } from '../lib/preferencias'
import { useModoAutomatico } from '../hooks/useModoAutomatico'
import Carta from './Carta'
import ControlesSonido from './ControlesSonido'
import type { Cantor } from '../hooks/useCantor'

type Props = {
  sala: Sala
  cartas: CartaCantada[]
  jugadores: Jugador[]
  enLinea: Set<string>
  personajes: Personaje[]
  porId: Map<number, Personaje>
  cantor: Cantor
  /** Muestra la carta en cuanto el servidor responde, aunque el evento de tiempo real tarde o se pierda. */
  onCartaSacada: (carta: CartaCantada) => void
  recargar: () => Promise<void>
}

/** Pantalla del cantor en la TV mientras se juega (estado jugando o pausa). */
export default function JuegoAnfitrion({ sala, cartas, jugadores, enLinea, personajes, porId, cantor, onCartaSacada, recargar }: Props) {
  const [sacando, setSacando] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verTodas, setVerTodas] = useState(false)
  const sacandoRef = useRef(false)

  const jugando = sala.estado === 'jugando'
  const ultima = cartas.at(-1)
  const actual = ultima ? porId.get(ultima.personaje_id) : undefined
  const anteriores = cartas.slice(-6, -1).reverse()

  // Cantar cada carta NUEVA. La que ya estaba al abrir/recargar la pantalla no se canta.
  const cantada = useRef<number | null>(ultima?.id ?? null)
  const cantarCarta = cantor.cantar
  useEffect(() => {
    if (!ultima || !actual || ultima.id === cantada.current) return
    cantada.current = ultima.id
    cantarCarta(actual)
  }, [ultima, actual, cantarCarta])

  // Cualquier toque o tecla en esta pantalla sirve para desbloquear el audio
  const desbloquearSiHaceFalta = () => {
    if (!cantor.desbloqueado) cantor.desbloquear()
  }

  /** true = salió carta, null = ya no quedan, false = falló */
  const sacar = useCallback(async (): Promise<boolean | null> => {
    if (sacandoRef.current) return false
    sacandoRef.current = true
    setSacando(true)
    setError(null)
    const { data, error: err } = await supabase.rpc('sacar_carta', { p_sala_id: sala.id })
    sacandoRef.current = false
    setSacando(false)
    if (err) {
      setError(mensajeError(err))
      return false
    }
    // La carta llega a todos por tiempo real; esta pantalla además la agrega de inmediato.
    // (Si ya no quedan cartas, PostgREST puede devolver null o una fila con todo en null.)
    if (data?.id == null) {
      void recargar() // la ronda pasó a "terminada"
      return null
    }
    onCartaSacada(data)
    return true
  }, [sala.id, onCartaSacada, recargar])

  const auto = useModoAutomatico({ salaId: sala.id, estado: sala.estado, totalCartas: cartas.length, sacar })

  async function pausar(pausa: boolean) {
    setCambiando(true)
    setError(null)
    const { error: err } = await supabase.rpc('cambiar_estado', {
      p_sala_id: sala.id,
      p_estado: pausa ? 'pausa' : 'jugando',
    })
    await recargar()
    setCambiando(false)
    if (err) setError(mensajeError(err))
  }

  // Atajos de teclado para la laptop: espacio o → = siguiente carta, P = pausa
  useEffect(() => {
    const alTecla = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      desbloquearSiHaceFalta()
      if (e.repeat) return // dejar la tecla apretada no debe sacar varias cartas
      if ((e.key === ' ' || e.key === 'ArrowRight') && jugando) {
        e.preventDefault()
        void sacar()
      } else if (e.key.toLowerCase() === 'p') {
        void pausar(jugando)
      } else if (e.key.toLowerCase() === 'r' && actual) {
        cantor.cantar(actual)
      }
    }
    window.addEventListener('keydown', alTecla)
    return () => window.removeEventListener('keydown', alTecla)
  })

  // Cuenta regresiva del modo automático
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    if (!auto.proximaEn) return
    const t = setInterval(() => setAhora(Date.now()), 250)
    return () => clearInterval(t)
  }, [auto.proximaEn])
  const faltan = auto.proximaEn ? Math.max(0, Math.ceil((auto.proximaEn - ahora) / 1000)) : null

  const conectados = jugadores.filter((j) => enLinea.has(j.user_id)).length

  return (
    <div
      className="flex min-h-[calc(100dvh-2.5rem)] flex-col gap-[2vh] p-[2vw] pt-[1vh]"
      onPointerDownCapture={desbloquearSiHaceFalta}
    >
      {!cantor.desbloqueado && !cantor.silencio && (
        <button
          onClick={cantor.desbloquear}
          className="anim-carta rounded-2xl border-4 border-tinta bg-mostaza px-4 py-3 text-xl font-extrabold shadow moderna:glass-boton moderna:rounded-3xl moderna:outline-2 moderna:outline-mostaza/70"
        >
          🔇 El navegador bloqueó el sonido. Toca aquí para activarlo 🔊
        </button>
      )}
      <div className="grid flex-1 items-center gap-[3vw] lg:grid-cols-[auto_minmax(0,1fr)]">
        {/* Carta actual, enorme */}
        <div className="flex justify-center">
          {actual ? (
            <Carta
              key={ultima!.id}
              numero={actual.numero}
              nombre={actual.nombre}
              imagenUrl={urlPublica(actual.imagen_path)}
              className="anim-carta w-[min(80vw,34vw,calc((100dvh-15rem)*0.75))] min-w-[14rem]"
            />
          ) : (
            <div className="flex aspect-[3/4] w-[min(80vw,34vw,calc((100dvh-15rem)*0.75))] min-w-[14rem] flex-col items-center justify-center gap-4 rounded-3xl border-8 border-dashed border-tinta/30 p-6 text-center moderna:glass moderna:anim-entrada moderna:rounded-[2.5rem]">
              <p className="font-cartel text-[clamp(2rem,4vw,4rem)] text-rojo moderna:texto-degradado moderna:pb-1">¡Corre y se va!</p>
              <p className="text-[clamp(1rem,1.6vw,1.5rem)]">
                Presiona <strong>Siguiente carta</strong> (o la barra espaciadora) para sacar la primera.
              </p>
            </div>
          )}
        </div>

        {/* Nombre, verso y controles */}
        <div className="flex min-w-0 flex-col gap-[2.5vh]">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[clamp(1.2rem,2vw,2rem)] font-bold">
              Carta <span className="text-rojo">{cartas.length}</span> de {personajes.length}
            </p>
            <p className="text-[clamp(1rem,1.5vw,1.4rem)] text-tinta/70">
              Sala <span className="font-mono font-bold tracking-widest">{sala.codigo}</span> · {conectados}/
              {jugadores.length} jugadores conectados
            </p>
          </div>

          {actual && (
            <div key={ultima!.id} className="anim-carta">
              <p className="font-cartel text-[clamp(2.5rem,6vw,6.5rem)] leading-none text-rojo moderna:leading-[1.05] moderna:text-tinta">
                {actual.numero}. {actual.nombre}
              </p>
              {actual.verso && (
                <p className="mt-[2vh] text-[clamp(1.5rem,3.2vw,3.4rem)] leading-snug font-semibold italic moderna:font-medium moderna:not-italic moderna:text-tinta/80">
                  “{actual.verso}”
                </p>
              )}
            </div>
          )}

          {anteriores.length > 0 && (
            <div>
              <p className="mb-1 text-[clamp(0.9rem,1.2vw,1.2rem)] font-bold text-tinta/60">Anteriores</p>
              <ul className="flex gap-[1vw]">
                {anteriores.map((c) => {
                  const p = porId.get(c.personaje_id)
                  return (
                    <li key={c.id} className="w-[min(7.5vw,11vh)] min-w-[3.5rem]">
                      <Carta numero={p?.numero ?? 0} nombre={p?.nombre ?? '…'} imagenUrl={urlPublica(p?.imagen_path)} />
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </div>

      {sala.estado === 'pausa' && (
        <p className="rounded-2xl bg-mostaza py-3 text-center text-[clamp(1.4rem,2.5vw,2.4rem)] font-extrabold moderna:anim-entrada moderna:rounded-3xl moderna:border moderna:border-mostaza/50 moderna:bg-mostaza/25">
          ⏸️ Juego en pausa
        </p>
      )}
      {(error || auto.aviso) && (
        <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 text-center text-lg font-semibold text-rojo">
          {error ?? auto.aviso}
        </p>
      )}

      {/* Controles */}
      <div className="flex flex-wrap items-center gap-3 rounded-3xl border-4 border-tinta bg-white p-3 moderna:glass moderna:anim-entrada moderna:rounded-[2rem]">
        <button
          onClick={() => void sacar()}
          disabled={!jugando || sacando}
          className="min-h-16 min-w-[14rem] flex-1 rounded-2xl bg-verde px-6 text-2xl font-extrabold text-white shadow-lg disabled:opacity-50 sm:flex-none moderna:boton-vivo"
        >
          {sacando ? 'Sacando…' : 'Siguiente carta ▶'}
        </button>
        <button
          onClick={() => pausar(jugando)}
          disabled={cambiando}
          className="min-h-16 rounded-2xl border-4 border-tinta bg-mostaza px-5 text-xl font-extrabold disabled:opacity-50 moderna:glass-boton"
        >
          {jugando ? '⏸️ Pausa' : '▶️ Reanudar'}
        </button>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-papel px-3 py-2 moderna:glass-suave">
          <label className="flex min-h-12 cursor-pointer items-center gap-2 text-lg font-bold">
            <input
              type="checkbox"
              checked={auto.activo}
              disabled={!jugando}
              onChange={(e) => auto.encender(e.target.checked)}
              className="h-6 w-6 accent-verde"
            />
            Automático
          </label>
          <select
            value={auto.intervalo}
            onChange={(e) => auto.setIntervalo(Number(e.target.value))}
            className="min-h-12 rounded-xl border-2 border-tinta bg-white px-2 text-lg moderna:campo"
            aria-label="Segundos entre cartas"
          >
            {Array.from({ length: (INTERVALO_MAX - INTERVALO_MIN) / 2 + 1 }, (_, i) => INTERVALO_MIN + i * 2).map(
              (s) => (
                <option key={s} value={s}>
                  cada {s} s
                </option>
              ),
            )}
          </select>
          {faltan !== null && (
            <span className="min-w-[7rem] text-lg font-semibold tabular-nums">Siguiente en {faltan} s</span>
          )}
        </div>

        <button
          onClick={() => actual && cantor.cantar(actual)}
          disabled={!actual || cantor.silencio}
          className="min-h-16 rounded-2xl border-4 border-tinta bg-white px-5 text-xl font-extrabold disabled:opacity-40 moderna:glass-boton"
          title="Repetir (tecla R)"
        >
          🔁 Repetir
        </button>

        <ControlesSonido cantor={cantor} compacto />

        <button
          onClick={() => setVerTodas(true)}
          className="ml-auto min-h-16 rounded-2xl border-4 border-tinta/30 bg-white px-5 text-xl font-bold moderna:glass-boton"
        >
          🃏 Ver todas
        </button>
      </div>

      {verTodas && (
        <PanelTodas personajes={personajes} cartas={cartas} onCerrar={() => setVerTodas(false)} />
      )}
    </div>
  )
}

/** Panel lateral con todas las cartas: las que salieron en color, las pendientes en gris. */
function PanelTodas({
  personajes,
  cartas,
  onCerrar,
}: {
  personajes: Personaje[]
  cartas: CartaCantada[]
  onCerrar: () => void
}) {
  const orden = new Map(cartas.map((c) => [c.personaje_id, c.orden]))
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 moderna:bg-black/25"
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <aside
        className="flex h-full w-[min(40rem,92vw)] flex-col bg-papel shadow-2xl moderna:glass-fuerte moderna:panel-lateral moderna:rounded-l-[2rem]"
        role="dialog"
        aria-modal="true"
        aria-label="Todas las cartas"
      >
        <header className="flex items-center justify-between border-b-4 border-rojo px-5 py-3 moderna:border-b moderna:linea-vidrio">
          <h2 className="font-cartel text-2xl text-rojo moderna:text-tinta">
            Salieron {cartas.length} de {personajes.length}
          </h2>
          <button
            onClick={onCerrar}
            className="flex h-12 w-12 items-center justify-center text-3xl moderna:glass-boton moderna:rounded-full moderna:text-2xl"
            aria-label="Cerrar"
          >
            ×
          </button>
        </header>
        <ul className="grid grid-cols-4 gap-2 overflow-y-auto p-4 xl:grid-cols-5">
          {personajes.map((p) => {
            const salio = orden.get(p.id)
            return (
              <li key={p.id} className={`relative ${salio ? '' : 'opacity-35 grayscale'}`}>
                <Carta numero={p.numero} nombre={p.nombre} imagenUrl={urlPublica(p.imagen_path)} />
                {salio && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-rojo px-2 text-sm font-bold text-white moderna:shadow-md">
                    #{salio}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </aside>
    </div>
  )
}
