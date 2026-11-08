import { useEffect } from 'react'

// Wake Lock API: mantiene la pantalla encendida mientras se juega.
// El navegador la suelta sola al cambiar de pestaña o bloquear: hay que volver a pedirla al regresar.
// Safari la soporta desde iOS 16.4; donde no existe, simplemente no hace nada.

type Candado = { released: boolean; release: () => Promise<void> }
type ConWakeLock = Navigator & { wakeLock?: { request: (tipo: 'screen') => Promise<Candado> } }

export function useWakeLock(activo: boolean): void {
  useEffect(() => {
    const nav = navigator as ConWakeLock
    if (!activo || !nav.wakeLock) return
    let candado: Candado | null = null
    let vivo = true

    const pedir = async () => {
      if (!vivo || document.visibilityState !== 'visible') return
      if (candado && !candado.released) return
      try {
        candado = await nav.wakeLock!.request('screen')
      } catch {
        /* p. ej. batería baja o sin permiso: no pasa nada */
      }
    }

    void pedir()
    document.addEventListener('visibilitychange', pedir)
    // iOS a veces solo la concede tras un toque
    document.addEventListener('pointerdown', pedir, { passive: true })
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', pedir)
      document.removeEventListener('pointerdown', pedir)
      void candado?.release().catch(() => undefined)
    }
  }, [activo])
}
