import { minimoCartas, type ModoVictoria } from '../lib/database.types'
import PatronMini from './PatronMini'

const MODOS: { valor: ModoVictoria; texto: string; solo4?: boolean }[] = [
  { valor: 'llena', texto: 'Tabla llena' },
  { valor: 'linea', texto: 'Línea' },
  { valor: 'esquinas', texto: '4 esquinas' },
  { valor: 'centro', texto: 'Centro', solo4: true },
]

type Props = {
  tamano: number
  modo: ModoVictoria
  totalCartas: number
  disabled?: boolean
  /** Si el tamaño pasa a 3×3 con modo "centro", se cambia a "llena" (centro solo existe en 4×4). */
  onCambiar: (tamano: number, modo: ModoVictoria) => void
}

/** Selector de tamaño de tabla y modo de victoria (lobby y nueva ronda). */
export default function ConfigRonda({ tamano, modo, totalCartas, disabled, onCambiar }: Props) {
  const cambiar = (t: number, m: ModoVictoria) => onCambiar(t, t === 3 && m === 'centro' ? 'llena' : m)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-lg font-bold">Tamaño de tabla</p>
        <div className="flex gap-2">
          {[3, 4].map((t) => {
            const alcanza = totalCartas >= minimoCartas(t)
            return (
              <button
                key={t}
                type="button"
                onClick={() => cambiar(t, modo)}
                disabled={disabled || !alcanza}
                title={alcanza ? undefined : `Se necesitan ${minimoCartas(t)} cartas`}
                className={`min-h-14 flex-1 rounded-xl border-4 text-xl font-extrabold disabled:opacity-40 moderna:rounded-2xl ${
                  tamano === t
                    ? 'border-tinta bg-anil text-white moderna:boton-vivo moderna:border-0'
                    : 'border-tinta/30 bg-white moderna:glass-boton'
                }`}
              >
                {t}×{t}
              </button>
            )
          })}
        </div>
      </div>
      <div>
        <p className="mb-2 text-lg font-bold">¿Cómo se gana?</p>
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {MODOS.map((m) => {
            const activo = modo === m.valor
            return (
              <button
                key={m.valor}
                type="button"
                onClick={() => cambiar(tamano, m.valor)}
                disabled={disabled || (m.solo4 && tamano !== 4)}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border-4 px-2 text-lg font-bold disabled:opacity-40 moderna:rounded-2xl ${
                  activo
                    ? 'border-tinta bg-verde text-white moderna:boton-vivo moderna:border-0'
                    : 'border-tinta/30 bg-white moderna:glass-boton'
                }`}
              >
                <PatronMini n={m.solo4 ? 4 : tamano} modo={m.valor} conTexto={false} className="scale-90" />
                <span>
                  {m.texto}
                  {m.solo4 && <span className="block text-xs font-semibold">solo 4×4</span>}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
