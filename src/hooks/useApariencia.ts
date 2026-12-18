import { useSyncExternalStore } from 'react'
import { leerApariencia, suscribirApariencia, type Apariencia } from '../lib/apariencia'

/** Apariencia actual (piel + modo de color). Se actualiza al cambiarla aquí, en otra pestaña o en el sistema. */
export function useApariencia(): Apariencia {
  return useSyncExternalStore(suscribirApariencia, leerApariencia, leerApariencia)
}
