import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js'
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
  /** Como `conectado`, pero solo pasa a false tras unos segundos (para no parpadear el aviso). */
  conectadoEstable: boolean
  /** true solo durante la primera carga. */
  cargando: boolean
  error: string | null
  /** Vuelve a leer todo desde la base. */
  recargar: () => Promise<void>
  /** Agrega una carta que ya sabemos que salió (p. ej. la respuesta de sacar_carta), sin esperar al tiempo real. */
  agregarCarta: (carta: CartaCantada) => void
}

function insertarOrdenada(cartas: CartaCantada[], nueva: CartaCantada): CartaCantada[] {
  if (cartas.some((c) => c.id === nueva.id)) return cartas
  return [...cartas, nueva].sort((a, b) => a.orden - b.orden)
}

type EventosDuranteCarga = { sala: Sala | null; cartas: CartaCantada[]; jugadores: Map<number, Jugador> }
const sinEventos = (): EventosDuranteCarga => ({ sala: null, cartas: [], jugadores: new Map() })

/**
 * Estado de una sala en tiempo real. La base es la única fuente de verdad:
 * los eventos solo adelantan cambios; ante cualquier duda se recarga todo
 * (al suscribirse o reconectarse, al volver a la pestaña y al recuperar internet).
 */
export function useSalaEnVivo(
  salaId: number | null,
  userId: string | null,
  rol: 'jugador' | 'anfitrion' = 'jugador',
): SalaEnVivo {
  const [sala, setSala] = useState<Sala | null>(null)
  const [jugadores, setJugadores] = useState<Jugador[]>([])
  const [cartas, setCartas] = useState<CartaCantada[]>([])
  const [suscrito, setSuscrito] = useState(false)
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [reintento, setReintento] = useState(0)
  const suscritoRef = useRef(false)
  const rondaRef = useRef<number | null>(null)
  const estadoRef = useRef<string | null>(null)
  const cargaRef = useRef(0) // solo gana la carga más reciente
  // Eventos que llegan MIENTRAS se lee la base: la lectura puede ser anterior a ellos, así que se
  // vuelven a aplicar encima (si no, una carta o un frijolito desaparecería hasta la próxima lectura).
  const duranteCarga = useRef<EventosDuranteCarga>(sinEventos())

  const cargadaRef = useRef(false)
  const reintentoCarga = useRef<ReturnType<typeof setTimeout>>(undefined)

  const recargar = useCallback(async (): Promise<void> => {
    if (salaId === null) return
    const miCarga = ++cargaRef.current
    duranteCarga.current = sinEventos()

    // Si la sala ya está en pantalla, una lectura fallida (señal débil) NO debe taparla con un error:
    // se conserva lo que hay y se vuelve a intentar.
    const fallo = (mensaje: string) => {
      if (!cargadaRef.current) {
        setError(mensaje)
        setCargando(false)
      }
      clearTimeout(reintentoCarga.current)
      reintentoCarga.current = setTimeout(() => void recargar(), 5000)
    }

    const { data: s, error: e1 } = await supabase.from('salas').select('*').eq('id', salaId).maybeSingle()
    if (miCarga !== cargaRef.current) return
    if (e1 || !s) {
      fallo(e1 ? mensajeError(e1) : 'No encontramos esta sala, o ya no eres parte de ella.')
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
      fallo(mensajeError(j.error ?? c.error))
      return
    }

    const ev = duranteCarga.current
    const salaFinal = ev.sala ?? s
    if (salaFinal.ronda !== s.ronda) return void recargar() // cambió la ronda a media lectura

    rondaRef.current = salaFinal.ronda
    estadoRef.current = salaFinal.estado
    setSala(salaFinal)
    setJugadores([
      ...j.data.map((x) => ev.jugadores.get(x.id) ?? x),
      ...[...ev.jugadores.values()].filter((x) => !j.data.some((y) => y.id === x.id)),
    ])
    setCartas(ev.cartas.filter((x) => x.ronda === salaFinal.ronda).reduce(insertarOrdenada, c.data))
    cargadaRef.current = true
    setError(null)
    setCargando(false)
  }, [salaId])

  // La barra de carga solo aparece al abrir otra sala, no al recrear el canal
  useEffect(() => {
    if (salaId === null) return
    cargadaRef.current = false
    setCargando(true)
    return () => {
      cargaRef.current++ // descarta lecturas en curso
      clearTimeout(reintentoCarga.current)
    }
  }, [salaId])

  const agregarCarta = useCallback((carta: CartaCantada) => {
    duranteCarga.current.cartas.push(carta)
    if (carta.ronda !== rondaRef.current) return
    setCartas((cs) => insertarOrdenada(cs, carta))
  }, [])

  // Suscripción a cambios de la base
  useEffect(() => {
    if (salaId === null) return
    let vivo = true // los avisos de un canal ya reemplazado se ignoran
    let espera: ReturnType<typeof setTimeout> | undefined
    const alCambiarJugador = (cambio: RealtimePostgresChangesPayload<Jugador>) => {
      if (cambio.eventType === 'DELETE') {
        const id = (cambio.old as Partial<Jugador>).id
        setJugadores((js) => js.filter((x) => x.id !== id))
        return
      }
      const j = cambio.new
      if (j.sala_id !== salaId) return // (el filtro por user_id también trae mis filas de otras salas)
      duranteCarga.current.jugadores.set(j.id, j)
      setJugadores((js) =>
        js.some((x) => x.id === j.id) ? js.map((x) => (x.id === j.id ? j : x)) : [...js, j],
      )
    }

    const base: RealtimeChannel = supabase
      .channel(`sala-db:${salaId}:${Math.random().toString(36).slice(2)}`)
      .on<Sala>(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'salas', filter: `id=eq.${salaId}` },
        ({ new: nueva }) => {
          if (rondaRef.current !== null && nueva.ronda < rondaRef.current) return // aviso atrasado
          const cambioRonda = rondaRef.current !== null && nueva.ronda !== rondaRef.current
          const cambioEstado = estadoRef.current !== null && nueva.estado !== estadoRef.current
          estadoRef.current = nueva.estado
          duranteCarga.current.sala = nueva
          setSala(nueva)
          if (cambioRonda) {
            // Ronda nueva: las cartas y tablas cambian; mejor leer todo de nuevo.
            rondaRef.current = nueva.ronda
            setCartas([])
            void recargar()
          } else if (cambioEstado && rol === 'jugador') {
            // El jugador no escucha los cambios de los demás (ver abajo): al cambiar el estado
            // (p. ej. hay ganador) relee todo para tener la tabla del ganador al día.
            void recargar()
          }
        },
      )
      .on<CartaCantada>(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'cartas_cantadas', filter: `sala_id=eq.${salaId}` },
        ({ new: carta }) => {
          duranteCarga.current.cartas.push(carta)
          if (carta.ronda !== rondaRef.current) return // evento de otra ronda: se ignora
          setCartas((cs) => insertarOrdenada(cs, carta))
        },
      )

    // Cuidado con el límite de mensajes por segundo de Supabase Realtime (100/s en el plan gratis):
    // cada frijolito es un UPDATE en `jugadores`, y si los 30 teléfonos escucharan los de todos,
    // cada carta generaría cientos de mensajes. Por eso:
    //  * el anfitrión (TV) escucha todos los cambios de jugadores de la sala;
    //  * el jugador solo escucha las altas (para la lista del lobby) y los cambios de SU fila.
    if (rol === 'anfitrion') {
      base.on<Jugador>(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jugadores', filter: `sala_id=eq.${salaId}` },
        alCambiarJugador,
      )
    } else {
      base.on<Jugador>(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'jugadores', filter: `sala_id=eq.${salaId}` },
        alCambiarJugador,
      )
      if (userId) {
        base.on<Jugador>(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'jugadores', filter: `user_id=eq.${userId}` },
          alCambiarJugador,
        )
      }
    }

    let canal: RealtimeChannel | null = base.subscribe((estado) => {
        if (!vivo) return
        suscritoRef.current = estado === 'SUBSCRIBED'
        if (estado === 'SUBSCRIBED') {
          setSuscrito(true)
          void recargar() // también al reconectarse: pudimos perder eventos
        } else {
          setSuscrito(false)
          // Si el canal se cayó o expiró, lo recreamos en unos segundos
          // (con un poco de azar, para que 30 teléfonos no vuelvan todos en el mismo instante)
          clearTimeout(espera)
          espera = setTimeout(() => setReintento((n) => n + 1), 3000 + Math.random() * 2000)
        }
      })

    return () => {
      vivo = false
      clearTimeout(espera)
      suscritoRef.current = false
      if (canal) void supabase.removeChannel(canal)
      canal = null
    }
  }, [salaId, userId, rol, recargar, reintento])

  // Resincronizar al volver a la pestaña o al recuperar internet
  useEffect(() => {
    if (salaId === null) return
    // Al despertar el teléfono el canal puede seguir "muerto" sin avisar: si no está suscrito, se recrea.
    const revisarCanal = () => {
      if (!suscritoRef.current) setReintento((n) => n + 1)
    }
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      void recargar()
      setTimeout(revisarCanal, 1500)
    }
    const alConectar = () => {
      setEnLinea(true)
      void recargar()
      setTimeout(revisarCanal, 1500)
    }
    // Red de seguridad: releer todo cada 30 s mientras la pantalla está visible
    const periodico = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void recargar()
    }, 30_000)
    const alDesconectar = () => setEnLinea(false)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    window.addEventListener('offline', alDesconectar)
    return () => {
      clearInterval(periodico)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
      window.removeEventListener('offline', alDesconectar)
    }
  }, [salaId, recargar])

  // El aviso de "Reconectando…" solo aparece si la desconexión dura más de 2 s
  const conectado = suscrito && enLinea
  const [conectadoEstable, setConectadoEstable] = useState(true)
  useEffect(() => {
    if (conectado) {
      setConectadoEstable(true)
      return
    }
    const t = setTimeout(() => setConectadoEstable(false), 2000)
    return () => clearTimeout(t)
  }, [conectado])

  const miJugador = userId ? (jugadores.find((j) => j.user_id === userId) ?? null) : null

  return {
    sala,
    jugadores,
    cartas,
    miJugador,
    conectado,
    conectadoEstable,
    cargando,
    error,
    recargar,
    agregarCarta,
  }
}
