import type { Personaje } from '../lib/database.types'
import { urlPublica } from '../lib/supabase'
import Carta from './Carta'

type Props = {
  /** ids de personajes, fila por fila */
  tabla: number[]
  porId: Map<number, Personaje>
  className?: string
  /** Contenido extra sobre cada carta (frijolito, resaltado…) */
  encima?: (personajeId: number) => React.ReactNode
  /** Si se da, cada casilla es un botón */
  onTocar?: (personajeId: number) => void
  /** Índices de casillas a resaltar (patrón ganador); las demás se apagan. */
  resaltar?: Set<number>
}

/** Cuadrícula n×n de cartas (la tabla de un jugador). */
export default function Tabla({ tabla, porId, className = '', encima, onTocar, resaltar }: Props) {
  const n = Math.round(Math.sqrt(tabla.length))
  return (
    <div
      className={`grid gap-[1.5%] rounded-xl border-4 border-tinta bg-mostaza p-[2%] shadow-lg moderna:glass moderna:gap-[2%] moderna:rounded-[1.75rem] moderna:p-[2.5%] ${className}`}
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
    >
      {tabla.map((id, i) => {
        const p = porId.get(id)
        const estilo = !resaltar
          ? ''
          : resaltar.has(i)
            ? 'rounded-[6%] ring-[0.4rem] ring-rosa ring-offset-2 ring-offset-mostaza relative z-10 moderna:rounded-[9%] moderna:ring-[0.3rem] moderna:ring-offset-transparent'
            : 'opacity-35 grayscale'
        const carta = (
          <Carta
            className={estilo}
            numero={p?.numero ?? 0}
            nombre={p?.nombre ?? '…'}
            imagenUrl={urlPublica(p?.imagen_path)}
          >
            {encima?.(id)}
          </Carta>
        )
        return onTocar ? (
          <button
            key={id}
            type="button"
            onClick={() => onTocar(id)}
            className="block w-full text-left active:scale-95 moderna:transition-transform moderna:duration-150 moderna:ease-out"
            aria-label={p?.nombre}
          >
            {carta}
          </button>
        ) : (
          <div key={id}>{carta}</div>
        )
      })}
    </div>
  )
}
