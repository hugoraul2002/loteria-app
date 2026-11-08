import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'

/**
 * Frijolitos del jugador con actualización optimista:
 * se pintan al instante, se guardan con `marcar` y, si falla, se revierte.
 * Mientras no haya llamadas pendientes, manda lo que diga el servidor.
 */
export function useMarcas(salaId: number | null, marcasServidor: number[] | null) {
  const [marcas, setMarcas] = useState<Set<number>>(() => new Set(marcasServidor ?? []))
  const [error, setError] = useState<string | null>(null)
  const pendientes = useRef(0)
  const actuales = useRef(marcas)
  actuales.current = marcas

  // Sincronizar con el servidor (realtime o recarga) cuando no estamos esperando respuestas
  const firma = (marcasServidor ?? []).join(',')
  useEffect(() => {
    if (pendientes.current === 0) setMarcas(new Set(marcasServidor ?? []))
    // Solo depende de la firma (el contenido), no de la identidad del arreglo.
  }, [firma])

  const poner = useCallback(
    async (personajeId: number, marcado: boolean) => {
      if (salaId === null) return
      if (actuales.current.has(personajeId) === marcado) return
      setError(null)
      const aplicar = (s: Set<number>, v: boolean) => {
        const n = new Set(s)
        if (v) n.add(personajeId)
        else n.delete(personajeId)
        return n
      }
      setMarcas((s) => aplicar(s, marcado))
      pendientes.current++
      const { data, error: err } = await supabase.rpc('marcar', {
        p_sala_id: salaId,
        p_personaje_id: personajeId,
        p_marcado: marcado,
      })
      pendientes.current--
      if (err) {
        setMarcas((s) => aplicar(s, !marcado)) // revertir
        setError(mensajeError(err))
      } else if (pendientes.current === 0 && data) {
        setMarcas(new Set(data))
      }
    },
    [salaId],
  )

  const alternar = useCallback(
    (personajeId: number) => poner(personajeId, !actuales.current.has(personajeId)),
    [poner],
  )

  return { marcas, alternar, poner, error, limpiarError: () => setError(null) }
}
