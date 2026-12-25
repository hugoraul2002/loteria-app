import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import type { ResultadoReclamo } from '../lib/database.types'

const MENSAJE: Record<ResultadoReclamo['motivo'], string> = {
  gano: '¡LOTERÍA! ¡Ganaste! 🎉',
  faltan_cartas: '¡Todavía no! Te faltan cartas por salir.',
  ya_hay_ganador: '¡Ay! Alguien gritó lotería primero.',
  ronda_no_activa: 'La ronda no está en juego ahorita.',
}

/**
 * Botón gigante "¡LOTERÍA!" fijo abajo. Muestra una animación y pregunta al servidor,
 * que valida contra las cartas que realmente salieron (no contra los frijolitos).
 */
export default function BotonLoteria({ salaId, recargar }: { salaId: number; recargar: () => Promise<void> }) {
  const [gritando, setGritando] = useState(false)
  const [resultado, setResultado] = useState<{ texto: string; bueno: boolean } | null>(null)

  useEffect(() => {
    if (!resultado) return
    const t = setTimeout(() => setResultado(null), 3500)
    return () => clearTimeout(t)
  }, [resultado])

  async function gritar() {
    if (gritando) return
    setGritando(true)
    setResultado(null)
    navigator.vibrate?.([60, 40, 60])
    // Pequeña pausa para que se vea la animación del grito
    const [{ data, error }] = await Promise.all([
      supabase.rpc('reclamar_loteria', { p_sala_id: salaId }),
      new Promise((r) => setTimeout(r, 700)),
    ])
    setGritando(false)
    if (error) return setResultado({ texto: mensajeError(error), bueno: false })
    const r = data as unknown as ResultadoReclamo
    setResultado({ texto: MENSAJE[r.motivo] ?? 'Algo raro pasó.', bueno: r.valido })
    // Si la ronda ya terminó, mostrarlo aunque el aviso de tiempo real se haya perdido
    if (r.motivo !== 'faltan_cartas') void recargar()
  }

  return (
    <>
      {gritando && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-rojo/85 moderna:velo moderna:bg-rojo/55">
          <p className="anim-grito font-cartel text-[18vw] leading-none text-white drop-shadow-[0_6px_0_#2a1a12] moderna:text-[16vw] moderna:drop-shadow-[0_10px_30px_rgb(0_0_0/0.35)]">
            ¡LOTERÍA!
          </p>
        </div>
      )}

      {resultado && (
        <div
          role="alert"
          className={`anim-carta fixed inset-x-4 bottom-32 z-50 mx-auto max-w-md rounded-2xl border-4 border-tinta px-5 py-4 text-center text-2xl font-extrabold shadow-2xl moderna:rounded-3xl ${
            resultado.bueno
              ? 'bg-verde text-white moderna:boton-vivo moderna:border-0'
              : 'bg-mostaza text-tinta moderna:glass-fuerte moderna:outline-2 moderna:outline-mostaza/70'
          }`}
        >
          {resultado.texto}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-papel via-papel/95 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] moderna:barra-inferior">
        <button
          onClick={gritar}
          disabled={gritando}
          className="boton-loteria mx-auto block min-h-20 w-full max-w-lg rounded-3xl border-4 border-tinta bg-rojo font-cartel text-5xl text-white shadow-[0_6px_0_#2a1a12] transition-transform active:translate-y-1 active:shadow-[0_2px_0_#2a1a12] disabled:opacity-80"
        >
          ¡LOTERÍA!
        </button>
      </div>
    </>
  )
}
