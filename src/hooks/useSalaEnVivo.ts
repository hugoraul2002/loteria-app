import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import type { CartaCantada, Jugador, Sala } from '../lib/database.types'

export type SalaEnVivo = {
  sala: Sala | null
  jugadores: Jugador[]
  /** Cartas de la ronda actual, en el orden en que salieron. */
  cartas: CartaCantada[]
  miJugador: Jugador | null
  /** true si el canal de tiempo real está suscrito y hay internet. */
  conectado: boolean
  /** true solo durante la primera carga. */
  cargando: boolean
  error: string | null
  /** Vuelve a leer todo desde la base. */
  recargar: () => Promise<void>
}

function insertarOrdenada(cartas: CartaCantada[], nueva: CartaCantada): CartaCantada[] {
  if (cartas.some((c) => c.id === nueva.id)) return cartas
  return [...cartas, nueva].sort((a, b) => a.orden - b.orden)
}

/**
 * Estado de una sala en tiempo real. La base es la única fuente de verdad:
 * los eventos solo adelantan cambios; ante cualquier duda se recarga todo
 * (al suscribirse o reconectarse, al volver a la pestaña y al recuperar internet).
 */
export function useSalaEnVivo(salaId: number | null, userId: string | null): SalaEnVivo {
  const [sala, setSala] = useState<Sala | null>(null)
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [cartas, setCartas] = useState<CartaCantada[]>([])
  const [suscrito, setSuscrito] = useState(false)
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const rondaRef = useRef<number | null>(null)
  const cargaRef = useRef(0) // solo gana la carga más reciente

  const recargar = useCallback(async () => {
    if (salaId === null) return
    const miCarga = ++cargaRef.current

    const { data: s, error: e1 } = await supabase.from('salas').select('*').eq('id', salaId).maybeSingle()
    if (miCarga !== cargaRef.current) return
    if (e1 || !s) {
      setError(e1 ? mensajeError(e1) : 'No encontramos esta sala, o ya no eres parte de ella.')
      setCargando(false)
      return
    }

    const [j, c] = await Promise.all([
      supabase.from('jugadores').select('*').eq('sala_id', salaId).order('created_at'),
      supabase
        .from('cartas_cantadas')
        .select('*')
        .eq('sala_id', salaId)
        .eq('ronda', s.ronda)
        .order('orden'),
    ])
    if (miCarga !== cargaRef.current) return
    if (j.error || c.error) {
      setError(mensajeError(j.error ?? c.error))
      setCargando(false)
      return
    }

    rondaRef.current = s.ronda
    setSala(s)
    setJugadores(j.data)
    setCartas(c.data)
    setError(null)
    setCargando(false)
  }, [salaId])

  // Suscripción a cambios de la base
  useEffect(() => {
    if (salaId === null) return
    setCargando(true)
    let canal: RealtimeChannel | null = supabase
      .channel(`sala-db:${salaId}:${Math.random().toString(36).slice(2)}`)
      .on<Sala>(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'salas', filter: `id=eq.${salaId}` },
        ({ new: nueva }) => {
          const cambioRonda = rondaRef.current !== null && nueva.ronda !== rondaRef.current
          setSala(nueva)
          if (cambioRonda) {
            // Ronda nueva: las cartas y tablas cambian; mejor leer todo de nuevo.
            rondaRef.current = nueva.ronda
            setCartas([])
            void recargar()
          }
        },
      )
      .on<CartaCantada>(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cartas_cantadas', filter: `sala_id=eq.${salaId}` },
        ({ new: carta }) => {
          if (carta.ronda !== rondaRef.current) return // evento de otra ronda: se ignora
          setCartas((cs) => insertarOrdenada(cs, carta))
        },
      )
      .on<Jugador>(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jugadores', filter: `sala_id=eq.${salaId}` },
        (cambio) => {
          if (cambio.eventType === 'DELETE') {
            const id = (cambio.old as Partial<Jugador>).id
            setJugadores((js) => js.filter((x) => x.id !== id))
            return
          }
          const j = cambio.new
          setJugadores((js) =>
            js.some((x) => x.id === j.id) ? js.map((x) => (x.id === j.id ? j : x)) : [...js, j],
          )
        },
      )
      .subscribe((estado) => {
        if (estado === 'SUBSCRIBED') {
          setSuscrito(true)
          void recargar() // también al reconectarse: pudimos perder eventos
        } else {
          setSuscrito(false)
        }
      })

    return () => {
      if (canal) void supabase.removeChannel(canal)
      canal = null
    }
  }, [salaId, recargar])

  // Resincronizar al volver a la pestaña o al recuperar internet
  useEffect(() => {
    if (salaId === null) return
    const alVolver = () => {
      if (document.visibilityState === 'visible') void recargar()
    }
    const alConectar = () => {
      setEnLinea(true)
      void recargar()
    }
    const alDesconectar = () => setEnLinea(false)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    window.addEventListener('offline', alDesconectar)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
      window.removeEventListener('offline', alDesconectar)
    }
  }, [salaId, recargar])

  const miJugador = userId ? (jugadores.find((j) => j.user_id === userId) ?? null) : null

  return {
    sala,
    jugadores,
    cartas,
    miJugador,
    conectado: suscrito && enLinea,
    cargando,
    error,
    recargar,
  }
}
