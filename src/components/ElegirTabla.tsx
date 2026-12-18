import { useCallback, useEffect, useState } from 'react'
import type { Personaje } from '../lib/database.types'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import Tabla from './Tabla'

type Props = {
  salaId: number
  /** Cambian las opciones si cambia el tamaño o la ronda */
  tamano: number
  ronda: number
  porId: Map<number, Personaje>
  onElegida: () => void
  onCancelar?: () => void
}

/** El jugador ve 3 tablas al azar (generadas por el servidor) y se queda con una. */
export default function ElegirTabla({ salaId, tamano, ronda, porId, onElegida, onCancelar }: Props) {
  const [opciones, setOpciones] = useState<number[][] | null>(null)
  const [indice, setIndice] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generar = useCallback(async () => {
    setOpciones(null)
    setError(null)
    setIndice(0)
    const rs = await Promise.all(
      [0, 1, 2].map(() => supabase.rpc('generar_tabla', { p_sala_id: salaId })),
    )
    const fallo = rs.find((r) => r.error)
    if (fallo?.error) return setError(mensajeError(fallo.error))
    setOpciones(rs.map((r) => r.data ?? []))
  }, [salaId])

  useEffect(() => {
    void generar()
  }, [generar, tamano, ronda])

  async function elegir() {
    const tabla = opciones?.[indice]
    if (!tabla) return
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('elegir_tabla', { p_sala_id: salaId, p_tabla: tabla })
    setOcupado(false)
    if (err) {
      setError(mensajeError(err))
      // Si el anfitrión cambió el tamaño mientras elegía, generamos otras.
      if (err.message.startsWith('TABLA_TAMANO_INVALIDO')) void generar()
      return
    }
    onElegida()
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-center font-cartel text-3xl text-rojo moderna:text-tinta">Elige tu tabla</h2>

      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Opciones de tabla">
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            role="tab"
            aria-selected={indice === i}
            onClick={() => setIndice(i)}
            className={`min-h-14 rounded-xl border-4 text-lg font-extrabold moderna:rounded-2xl ${
              indice === i
                ? 'border-tinta bg-rojo text-white moderna:boton-vivo moderna:border-0'
                : 'border-tinta/30 bg-white moderna:glass-boton'
            }`}
          >
            Tabla {i + 1}
          </button>
        ))}
      </div>

      {opciones?.[indice] ? (
        <Tabla key={indice} tabla={opciones[indice]} porId={porId} className="moderna:anim-entrada" />
      ) : (
        !error && (
          <div className="flex aspect-square items-center justify-center rounded-xl border-4 border-dashed border-tinta/30 text-lg font-semibold moderna:animate-pulse moderna:rounded-[1.75rem] moderna:border-2 moderna:border-tinta/20 moderna:bg-white/30 dark:bg-white/5">
            Revolviendo cartas…
          </div>
        )
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
          {error}
        </p>
      )}

      <button
        onClick={elegir}
        disabled={ocupado || !opciones}
        className="min-h-16 rounded-2xl bg-verde text-2xl font-extrabold text-white shadow-lg disabled:opacity-50 moderna:boton-vivo"
      >
        {ocupado ? 'Guardando…' : '¡Me quedo con esta!'}
      </button>
      <div className="flex gap-2">
        <button
          onClick={generar}
          disabled={ocupado}
          className="min-h-12 flex-1 rounded-xl border-2 border-tinta bg-white font-bold moderna:glass-boton moderna:rounded-2xl"
        >
          🔀 Otras 3 tablas
        </button>
        {onCancelar && (
          <button onClick={onCancelar} className="min-h-12 flex-1 rounded-xl font-semibold underline">
            Conservar la mía
          </button>
        )}
      </div>
    </section>
  )
}
