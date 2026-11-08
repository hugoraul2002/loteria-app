import type { ModoVictoria } from '../lib/database.types'
import { casillasEjemplo, NOMBRE_MODO } from '../lib/patrones'

/** Dibujito del patrón para ganar (las casillas que cuentan en rosa). */
export default function PatronMini({
  n,
  modo,
  className = '',
  conTexto = true,
}: {
  n: number
  modo: ModoVictoria
  className?: string
  conTexto?: boolean
}) {
  const marcadas = casillasEjemplo(n, modo)
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        className="grid w-10 shrink-0 gap-[2px] rounded border-2 border-tinta bg-tinta p-[2px]"
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        aria-hidden="true"
      >
        {Array.from({ length: n * n }, (_, i) => (
          <span key={i} className={`aspect-square ${marcadas.has(i) ? 'bg-rosa' : 'bg-white'}`} />
        ))}
      </div>
      {conTexto && (
        <span className="leading-tight font-semibold">
          {NOMBRE_MODO[modo]}
          {modo === 'linea' && <span className="block text-xs font-normal opacity-70">cualquiera</span>}
        </span>
      )}
    </div>
  )
}
