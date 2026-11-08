import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Jugador, Reclamo } from '../lib/database.types'

export type AvisoReclamo = { id: number; nombre: string }

/**
 * Escucha los "¡Lotería!" falsos de la ronda actual (para el aviso divertido en la TV).
 * Cada aviso se quita solo a los pocos segundos.
 */
export function useReclamosFalsos(salaId: number, ronda: number, jugadores: Jugador[]): AvisoReclamo[] {
  const [avisos, setAvisos] = useState<AvisoReclamo[]>([])
  const nombres = useRef(new Map<number, string>())
  nombres.current = new Map(jugadores.map((j) => [j.id, j.nombre]))

  useEffect(() => {
    const canal = supabase
      .channel(`reclamos:${salaId}:${Math.random().toString(36).slice(2)}`)
      .on<Reclamo>(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reclamos', filter: `sala_id=eq.${salaId}` },
        ({ new: r }) => {
          if (r.valido || r.ronda !== ronda) return
          const aviso = { id: r.id, nombre: nombres.current.get(r.jugador_id) ?? 'Alguien' }
          setAvisos((a) => [...a.slice(-2), aviso])
          setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== aviso.id)), 5000)
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(canal)
    }
  }, [salaId, ronda])

  return avisos
}
