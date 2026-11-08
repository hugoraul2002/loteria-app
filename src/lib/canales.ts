import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

// supabase-js reutiliza un canal si ya existe otro con el mismo nombre, aunque se esté cerrando
// (pasa con el doble montaje de React en desarrollo). Para canales con nombre fijo
// (presencia, avisos entre pantallas) hay que esperar a que el anterior termine de cerrarse.
const cerrando = new Map<string, Promise<unknown>>()

/**
 * Abre un canal con nombre fijo de forma segura. `configurar` registra los eventos y llama
 * a subscribe(). Devuelve una función para cerrarlo (úsala en la limpieza del efecto).
 */
export function abrirCanalCompartido(
  tema: string,
  opciones: Parameters<typeof supabase.channel>[1],
  configurar: (canal: RealtimeChannel) => void,
): () => void {
  let activo = true
  let canal: RealtimeChannel | null = null

  void (async () => {
    await cerrando.get(tema)
    if (!activo) return
    canal = supabase.channel(tema, opciones)
    configurar(canal)
  })()

  return () => {
    activo = false
    if (!canal) return
    const p = supabase.removeChannel(canal).finally(() => {
      if (cerrando.get(tema) === p) cerrando.delete(tema)
    })
    cerrando.set(tema, p)
  }
}
