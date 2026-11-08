import { useEffect, useState } from 'react'
import { abrirCanalCompartido } from '../lib/canales'

export type MiPresencia = { userId: string; nombre: string; rol: 'jugador' | 'anfitrion' }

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
    return abrirCanalCompartido(`sala:${codigo}`, { config: { presence: { key: userId } } }, (c) => {
      c.on('presence', { event: 'sync' }, () => {
        // Un mismo usuario puede tener varias conexiones (pestañas). Solo cuentan las de jugador:
        // si el anfitrión también juega desde su navegador, su pantalla de TV no lo deja "verde".
        const estado = c.presenceState<{ rol?: string }>()
        const jugadores = Object.entries(estado)
          .filter(([, metas]) => metas.some((m) => m.rol === 'jugador'))
          .map(([key]) => key)
        setEnLinea(new Set(jugadores))
      }).subscribe((s) => {
        // También al reconectarse: hay que volver a anunciarse.
        if (s === 'SUBSCRIBED') void c.track({ nombre, rol, desde: Date.now() })
      })
    })
  }, [codigo, userId, nombre, rol])

  return enLinea
}
