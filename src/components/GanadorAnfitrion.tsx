import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CartaCantada, Jugador, ModoVictoria, Personaje, Sala } from '../lib/database.types'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { NOMBRE_MODO } from '../lib/patrones'
import TablaGanadora from './TablaGanadora'
import ConfigRonda from './ConfigRonda'
import Confeti from './Confeti'

type Props = {
  sala: Sala
  jugadores: Jugador[]
  cartas: CartaCantada[]
  personajes: Personaje[]
  porId: Map<number, Personaje>
  recargar: () => Promise<void>
}

/** Pantalla de la TV cuando termina la ronda: celebración, tabla ganadora, nueva ronda o cerrar sala. */
export default function GanadorAnfitrion({ sala, jugadores, cartas, personajes, porId, recargar }: Props) {
  const navegar = useNavigate()
  const ganador = jugadores.find((j) => j.id === sala.ganador_jugador_id) ?? null
  const [tamano, setTamano] = useState(sala.tamano_tabla)
  const [modo, setModo] = useState<ModoVictoria>(sala.modo_victoria)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmarCierre, setConfirmarCierre] = useState(false)

  async function nuevaRonda() {
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('nueva_ronda', {
      p_sala_id: sala.id,
      p_tamano: tamano,
      p_modo: modo,
    })
    // Leer la sala ya: si el aviso de tiempo real tarda, el botón seguiría activo y un segundo toque
    // crearía OTRA ronda, borrando las tablas recién elegidas.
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
    <div className="grid gap-[3vw] p-[2vw] lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      {ganador && <Confeti segundos={8} />}

      <section className="flex flex-col items-center gap-[2vh] text-center">
        {ganador ? (
          <>
            <p className="anim-grito font-cartel text-[clamp(3rem,8vw,8rem)] leading-none text-rojo drop-shadow-[0_5px_0_#2a1a12] moderna:texto-degradado moderna:pb-[0.08em] moderna:drop-shadow-none">
              ¡LOTERÍA!
            </p>
            <p className="text-[clamp(1.8rem,4vw,4rem)] font-extrabold">
              Ganó <span className="text-rosa">{ganador.nombre}</span>
            </p>
            <p className="text-[clamp(1rem,1.6vw,1.5rem)] text-tinta/70">
              {NOMBRE_MODO[sala.modo_victoria]} · con {cartas.length} cartas
            </p>
            {ganador.tabla && (
              <TablaGanadora
                tabla={ganador.tabla}
                sala={sala}
                cartas={cartas}
                porId={porId}
                className="w-[min(90vw,48vw,calc((100dvh-20rem)*0.75))] min-w-[16rem] moderna:anim-entrada"
              />
            )}
          </>
        ) : (
          <>
            <p className="font-cartel text-[clamp(2.5rem,6vw,6rem)] leading-none text-rojo moderna:text-tinta">Se acabaron las cartas</p>
            <p className="text-[clamp(1.4rem,3vw,3rem)] font-bold">Esta vez nadie gritó lotería 🤷</p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-4 self-start rounded-3xl border-4 border-tinta bg-white p-5 moderna:glass moderna:anim-entrada moderna:rounded-[2rem]">
        <h2 className="font-cartel text-3xl text-rojo moderna:text-tinta">Otra ronda</h2>
        <ConfigRonda
          tamano={tamano}
          modo={modo}
          totalCartas={personajes.length}
          disabled={ocupado}
          onCambiar={(t, m) => {
            setTamano(t)
            setModo(m)
          }}
        />
        {error && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            {error}
          </p>
        )}
        <button
          onClick={nuevaRonda}
          disabled={ocupado}
          className="min-h-16 rounded-2xl bg-verde text-3xl font-extrabold text-white shadow-lg disabled:opacity-50 moderna:boton-vivo"
        >
          🔄 Nueva ronda
        </button>
        <p className="text-tinta/70">Todos vuelven a elegir tabla. Los jugadores siguen en la sala.</p>

        <div className="border-t-2 border-tinta/10 pt-3 text-right moderna:border-t moderna:linea-vidrio">
          {confirmarCierre ? (
            <span className="inline-flex items-center gap-2">
              <span className="font-semibold">¿Terminar la reunión y cerrar la sala?</span>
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
            <button onClick={() => setConfirmarCierre(true)} className="min-h-12 px-3 font-semibold text-rojo underline">
              Cerrar sala
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
