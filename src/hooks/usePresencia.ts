import { useEffect, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type MiPresencia = { userId: string; nombre: string; rol: 'jugador' | 'anfitrion' }

// supabase-js reutiliza un canal si ya existe otro con el mismo nombre, aunque se esté cerrando.
// Por eso, antes de abrir `sala:{codigo}` esperamos a que termine de cerrarse el anterior.
const cerrando = new Map<string, Promise<unknown>>()

/**
 * Presencia en el canal `sala:{codigo}`: anuncia que estoy conectado y devuelve
 * los user_id de los JUGADORES conectados ahora mismo (punto verde en la TV).
 */
export function usePresencia(codigo: string | null, yo: MiPresencia | null): Set<string> {
  const [enLinea, setEnLinea] = useState<Set<string>>(() => new Set())
  const userId = yo?.userId ?? null
  const nombre = yo?.nombre ?? ''
  const rol = yo?.rol ?? 'jugador'

  useEffect(() => {
    if (!codigo || !userId) return
    const tema = `sala:${codigo}`
    let activo = true
    let canal: RealtimeChannel | null = null

    void (async () => {
      await cerrando.get(tema)
      if (!activo) return
      const c = supabase.channel(tema, { config: { presence: { key: userId } } })
      canal = c
      c.on('presence', { event: 'sync' }, () => {
        // Un mismo usuario puede tener varias conexiones (pestañas). Solo cuentan las de jugador:
        // si el anfitrión también juega desde su navegador, su pantalla de TV no lo deja "verde".
        const estado = c.presenceState<{ rol?: string }>()
        const jugadores = Object.entries(estado)
          .filter(([, metas]) => metas.some((m) => m.rol === 'jugador'))
          .map(([key]) => key)
        setEnLinea(new Set(jugadores))
      }).subscribe((estado) => {
        // También al reconectarse: hay que volver a anunciarse.
        if (estado === 'SUBSCRIBED') void c.track({ nombre, rol, desde: Date.now() })
      })
    })()

    return () => {
      activo = false
      if (canal) {
        const p = supabase.removeChannel(canal).finally(() => {
          if (cerrando.get(tema) === p) cerrando.delete(tema)
        })
        cerrando.set(tema, p)
      }
    }
  }, [codigo, userId, nombre, rol])

  return enLinea
}
