import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSalaEnVivo } from '../hooks/useSalaEnVivo'
import { useBaraja } from '../hooks/useBaraja'
import { usePresencia } from '../hooks/usePresencia'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { limpiarCodigo } from '../lib/preferencias'
import { minimoCartas, type Jugador, type ModoVictoria, type Sala } from '../lib/database.types'
import { RequiereAdmin } from '../components/AdminLayout'
import QRSala from '../components/QRSala'
import BarraCarga from '../components/BarraCarga'
import PapelPicado from '../components/PapelPicado'
import JuegoAnfitrion from '../components/JuegoAnfitrion'

export const MODOS: { valor: ModoVictoria; texto: string; solo4?: boolean }[] = [
  { valor: 'llena', texto: 'Tabla llena' },
  { valor: 'linea', texto: 'Línea' },
  { valor: 'esquinas', texto: '4 esquinas' },
  { valor: 'centro', texto: 'Centro', solo4: true },
]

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

  const vivo = useSalaEnVivo(salaId, userId)
  const baraja = useBaraja(vivo.sala?.baraja_id ?? null)
  const enLinea = usePresencia(salaId ? codigo : null, { userId, nombre: 'Anfitrión', rol: 'anfitrion' })

  const error = errorSala ?? vivo.error ?? baraja.error
  if (error) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center text-xl">
        <p className="font-semibold text-rojo">{error}</p>
        <Link to="/admin" className="min-h-12 rounded-xl bg-rojo px-6 py-3 font-bold text-white">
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
      {!vivo.conectado && (
        <div className="fixed inset-x-0 top-0 z-50 bg-rojo py-2 text-center text-lg font-bold text-white">
          Reconectando…
        </div>
      )}
      <PapelPicado />
      {sala.estado === 'lobby' && (
        <Lobby sala={sala} jugadores={vivo.jugadores} enLinea={enLinea} totalCartas={baraja.personajes.length} />
      )}
      {(sala.estado === 'jugando' || sala.estado === 'pausa') && (
        <JuegoAnfitrion
          sala={sala}
          cartas={vivo.cartas}
          jugadores={vivo.jugadores}
          enLinea={enLinea}
          personajes={baraja.personajes}
          porId={baraja.porId}
        />
      )}
      {sala.estado === 'terminada' && (
        <div className="flex flex-col items-center gap-4 p-10 text-center">
          <p className="font-cartel text-5xl text-rojo">Ronda terminada</p>
          <p className="text-2xl">
            {sala.ganador_jugador_id
              ? `Ganó ${vivo.jugadores.find((j) => j.id === sala.ganador_jugador_id)?.nombre ?? 'alguien'}`
              : `Salieron las ${vivo.cartas.length} cartas.`}
          </p>
          <p className="text-tinta/70">La celebración y la nueva ronda llegan en la Fase 4.</p>
        </div>
      )}
    </main>
  )
}

function Lobby({
  sala,
  jugadores,
  enLinea,
  totalCartas,
}: {
  sala: Sala
  jugadores: Jugador[]
  enLinea: Set<string>
  totalCartas: number
}) {
  const navegar = useNavigate()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmarCierre, setConfirmarCierre] = useState(false)

  const n = sala.tamano_tabla
  const listos = jugadores.filter((j) => j.tabla && j.tabla.length === n * n).length

  async function configurar(tamano: number, modo: ModoVictoria) {
    // "Centro" solo existe en 4×4
    const modoFinal = tamano === 3 && modo === 'centro' ? 'llena' : modo
    if (tamano === sala.tamano_tabla && modoFinal === sala.modo_victoria) return
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('configurar_ronda', {
      p_sala_id: sala.id,
      p_tamano: tamano,
      p_modo: modoFinal,
    })
    setOcupado(false)
    if (err) setError(mensajeError(err))
  }

  async function comenzar() {
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('cambiar_estado', { p_sala_id: sala.id, p_estado: 'jugando' })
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
      <section className="flex flex-col items-center gap-[2vh] rounded-3xl border-4 border-tinta bg-white p-[2vw] text-center">
        <p className="text-[clamp(1.2rem,2.2vw,2rem)] font-bold">Entra desde tu teléfono con el código</p>
        <p className="font-mono text-[clamp(4rem,11vw,10rem)] leading-none font-black tracking-[0.15em] text-rojo">
          {sala.codigo}
        </p>
        <QRSala codigo={sala.codigo} />
      </section>

      {/* Jugadores y configuración */}
      <section className="flex flex-col gap-5">
        <div className="rounded-3xl border-4 border-tinta bg-white p-5">
          <h2 className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-cartel text-[clamp(1.6rem,2.6vw,2.6rem)] text-rojo">Jugadores</span>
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
                    className="flex items-center gap-3 rounded-xl bg-papel px-3 py-2 text-[clamp(1rem,1.6vw,1.5rem)]"
                  >
                    <span
                      className={`h-4 w-4 shrink-0 rounded-full ${conectado ? 'bg-verde' : 'bg-tinta/25'}`}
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

        <div className="flex flex-col gap-4 rounded-3xl border-4 border-tinta bg-white p-5">
          <div>
            <p className="mb-2 text-lg font-bold">Tamaño de tabla</p>
            <div className="flex gap-2">
              {[3, 4].map((t) => {
                const alcanza = totalCartas >= minimoCartas(t)
                return (
                  <button
                    key={t}
                    onClick={() => configurar(t, sala.modo_victoria)}
                    disabled={ocupado || !alcanza}
                    title={alcanza ? undefined : `Se necesitan ${minimoCartas(t)} cartas`}
                    className={`min-h-14 flex-1 rounded-xl border-4 text-xl font-extrabold disabled:opacity-40 ${
                      n === t ? 'border-tinta bg-anil text-white' : 'border-tinta/30 bg-white'
                    }`}
                  >
                    {t}×{t}
                  </button>
                )
              })}
            </div>
            {listos > 0 && (
              <p className="mt-1 text-sm text-tinta/60">Si cambias el tamaño, todos vuelven a elegir tabla.</p>
            )}
          </div>
          <div>
            <p className="mb-2 text-lg font-bold">¿Cómo se gana?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MODOS.map((m) => (
                <button
                  key={m.valor}
                  onClick={() => configurar(n, m.valor)}
                  disabled={ocupado || (m.solo4 && n !== 4)}
                  className={`min-h-14 rounded-xl border-4 text-lg font-bold disabled:opacity-40 ${
                    sala.modo_victoria === m.valor ? 'border-tinta bg-verde text-white' : 'border-tinta/30 bg-white'
                  }`}
                >
                  {m.texto}
                  {m.solo4 && <span className="block text-xs font-semibold">solo 4×4</span>}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t-2 border-tinta/10 pt-4">
            <button
              onClick={comenzar}
              disabled={ocupado || listos === 0}
              className="min-h-16 flex-1 rounded-2xl bg-rojo px-6 text-3xl font-extrabold text-white shadow-lg disabled:opacity-40"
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
                  className="min-h-12 rounded-xl bg-rojo px-4 font-bold text-white"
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
