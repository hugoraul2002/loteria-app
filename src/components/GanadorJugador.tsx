import type { CartaCantada, Jugador, Personaje, Sala } from '../lib/database.types'
import { NOMBRE_MODO } from '../lib/patrones'
import TablaGanadora from './TablaGanadora'
import Confeti from './Confeti'

/** Pantalla del teléfono cuando termina la ronda. */
export default function GanadorJugador({
  sala,
  jugadores,
  miJugador,
  cartas,
  porId,
}: {
  sala: Sala
  jugadores: Jugador[]
  miJugador: Jugador | null
  cartas: CartaCantada[]
  porId: Map<number, Personaje>
}) {
  const ganador = jugadores.find((j) => j.id === sala.ganador_jugador_id) ?? null
  const yoGane = !!ganador && ganador.id === miJugador?.id

  return (
    <section className="flex flex-col items-center gap-4 text-center">
      {ganador && <Confeti segundos={yoGane ? 10 : 5} />}

      {yoGane ? (
        <>
          <p className="anim-grito font-cartel text-6xl leading-none text-rojo drop-shadow-[0_4px_0_#2a1a12] moderna:texto-degradado moderna:pb-[0.08em] moderna:drop-shadow-none">
            ¡GANASTE!
          </p>
          <p className="text-xl font-bold">¡Lotería, {ganador.nombre}! 🎉</p>
        </>
      ) : ganador ? (
        <>
          <p className="font-cartel text-5xl leading-none text-rojo moderna:texto-degradado moderna:pb-[0.08em]">¡Lotería!</p>
          <p className="text-2xl font-bold">
            Ganó <span className="text-rosa">{ganador.nombre}</span>
          </p>
        </>
      ) : (
        <>
          <p className="font-cartel text-4xl leading-tight text-rojo moderna:text-tinta">Se acabaron las cartas</p>
          <p className="text-xl font-bold">Esta vez nadie ganó 🤷</p>
        </>
      )}

      {ganador?.tabla && (
        <>
          <p className="text-tinta/70">
            {NOMBRE_MODO[sala.modo_victoria]} · {yoGane ? 'tu tabla' : `la tabla de ${ganador.nombre}`}
          </p>
          <TablaGanadora tabla={ganador.tabla} sala={sala} cartas={cartas} porId={porId} className="w-full moderna:anim-entrada" />
        </>
      )}

      <p className="w-full rounded-xl bg-white px-4 py-4 text-lg font-semibold moderna:glass moderna:anim-entrada moderna:rounded-3xl">
        ⏳ Espera a que el anfitrión empiece otra ronda…
      </p>
    </section>
  )
}
