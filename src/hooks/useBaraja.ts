import { useEffect, useMemo, useState } from 'react'
import { supabase, urlPublica } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { precargarImagenes } from '../lib/imagenes'
import type { Personaje } from '../lib/database.types'

export type BarajaCargada = {
  personajes: Personaje[]
  porId: Map<number, Personaje>
  /** Avance de la precarga de imágenes, 0..1 */
  avance: number
  /** Datos e imágenes listos */
  lista: boolean
  error: string | null
}

/** Carga las cartas de una baraja y precarga todas sus imágenes (para que no parpadeen en el juego). */
export function useBaraja(barajaId: number | null): BarajaCargada {
  const [personajes, setPersonajes] = useState<Personaje[]>([])
  const [avance, setAvance] = useState(0)
  const [lista, setLista] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (barajaId === null) return
    let activo = true
    let reintento: ReturnType<typeof setTimeout> | undefined
    setLista(false)
    setAvance(0)
    async function cargar() {
      const { data, error: err } = await supabase
        .from('personajes')
        .select('*')
        .eq('baraja_id', barajaId!)
        .order('numero')
      if (!activo) return
      if (err) {
        setError(mensajeError(err))
        reintento = setTimeout(() => void cargar(), 3000)
        return
      }
      setError(null)
      setPersonajes(data)
      const urls = data.map((p) => urlPublica(p.imagen_path)).filter((u): u is string => !!u)
      // Con mala señal no dejamos a nadie atorado: a los 20 s entra y las fotos terminan de llegar solas.
      await Promise.race([
        precargarImagenes(urls, (a) => activo && setAvance(a)),
        new Promise((r) => setTimeout(r, 20_000)),
      ])
      if (activo) setLista(true)
    }
    void cargar()
    return () => {
      activo = false
      clearTimeout(reintento)
    }
  }, [barajaId])

  const porId = useMemo(() => new Map(personajes.map((p) => [p.id, p])), [personajes])
  return { personajes, porId, avance, lista, error }
}
