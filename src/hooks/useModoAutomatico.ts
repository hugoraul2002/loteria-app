import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { abrirCanalCompartido } from '../lib/canales'
import { guardarIntervalo, leerIntervalo } from '../lib/preferencias'
import type { EstadoSala } from '../lib/database.types'

type Opciones = {
  salaId: number
  estado: EstadoSala
  /** Cuántas cartas van: cuando cambia, el temporizador vuelve a empezar. */
  totalCartas: number
  /** Saca una carta. Devuelve true si salió, null si ya no quedan cartas, false si falló. */
  sacar: () => Promise<boolean | null>
}

/**
 * Modo automático del anfitrión: saca una carta cada X segundos (8–30).
 * Se apaga solo si el juego deja de estar "jugando" o si ya no hay cartas.
 * Solo una pantalla puede tenerlo encendido: al encenderlo se avisa a las demás
 * pantallas del anfitrión (canal `auto:{salaId}`) y esas lo apagan.
 */
export function useModoAutomatico({ salaId, estado, totalCartas, sacar }: Opciones) {
  const [activo, setActivo] = useState(false)
  const [intervalo, setIntervaloState] = useState(leerIntervalo)
  const [proximaEn, setProximaEn] = useState<number | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [reintento, setReintento] = useState(0)

  const pestana = useRef(Math.random().toString(36).slice(2))
  const canal = useRef<RealtimeChannel | null>(null)
  const sacarRef = useRef(sacar)
  sacarRef.current = sacar

  // Canal para que solo una pantalla controle el modo automático
  useEffect(() => {
    return abrirCanalCompartido(`auto:${salaId}`, { config: { broadcast: { self: false } } }, (c) => {
      canal.current = c
      c.on('broadcast', { event: 'auto' }, ({ payload }) => {
        if ((payload as { pestana?: string }).pestana === pestana.current) return
        setActivo((a) => {
          if (a) setAviso('Otra pantalla tomó el control del modo automático.')
          return false
        })
      }).subscribe()
    })
  }, [salaId])

  // Apagar si el juego se pausa o termina
  useEffect(() => {
    if (estado !== 'jugando') setActivo(false)
  }, [estado])

  // El temporizador: se reinicia con cada carta nueva (también las sacadas a mano)
  useEffect(() => {
    if (!activo || estado !== 'jugando') {
      setProximaEn(null)
      return
    }
    const ms = intervalo * 1000
    setProximaEn(Date.now() + ms)
    const t = setTimeout(async () => {
      setProximaEn(null)
      const r = await sacarRef.current()
      if (r === null) setActivo(false) // se acabaron las cartas
      else if (!r) setReintento((n) => n + 1) // falló (p. ej. sin señal): volver a intentar
    }, ms)
    return () => clearTimeout(t)
  }, [activo, estado, intervalo, totalCartas, reintento])

  const encender = useCallback((v: boolean) => {
    setAviso(null)
    setActivo(v)
    if (v) void canal.current?.send({ type: 'broadcast', event: 'auto', payload: { pestana: pestana.current } })
  }, [])

  const setIntervalo = useCallback((s: number) => {
    setIntervaloState(s)
    guardarIntervalo(s)
  }, [])

  return { activo, encender, apagar: () => setActivo(false), intervalo, setIntervalo, proximaEn, aviso }
}
