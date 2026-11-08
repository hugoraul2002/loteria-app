import type { CartaCantada, Personaje, Sala } from '../lib/database.types'
import { casillasGanadoras } from '../lib/patrones'
import Tabla from './Tabla'
import Frijolito from './Frijolito'

/**
 * Tabla del ganador con el patrón resaltado. El patrón se calcula SOLO para mostrarlo:
 * quién ganó ya lo decidió el servidor.
 */
export default function TablaGanadora({
  tabla,
  sala,
  cartas,
  porId,
  className = '',
}: {
  tabla: number[]
  sala: Sala
  cartas: CartaCantada[]
  porId: Map<number, Personaje>
  className?: string
}) {
  const cantadas = new Set(cartas.map((c) => c.personaje_id))
  const patron = casillasGanadoras(tabla, cantadas, sala.tamano_tabla, sala.modo_victoria)
  const resaltar = patron ? new Set(patron) : undefined
  return (
    <Tabla
      tabla={tabla}
      porId={porId}
      resaltar={resaltar}
      className={className}
      encima={(id) => (cantadas.has(id) ? <Frijolito /> : null)}
    />
  )
}
