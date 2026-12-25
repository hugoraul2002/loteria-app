import { useEffect, useRef, useState } from 'react'
import type { CartaCantada, Personaje, Sala } from '../lib/database.types'
import { urlPublica } from '../lib/supabase'
import { guardarAutoMarcar, leerAutoMarcar } from '../lib/preferencias'
import { useMarcas } from '../hooks/useMarcas'
import Carta from './Carta'
import Tabla from './Tabla'
import Frijolito from './Frijolito'
import PatronMini from './PatronMini'

type Props = {
  sala: Sala
  cartas: CartaCantada[]
  tabla: number[]
  marcasServidor: number[]
  porId: Map<number, Personaje>
}

export default function JuegoJugador({ sala, cartas, tabla, marcasServidor, porId }: Props) {
  const { marcas, alternar, poner, error, limpiarError } = useMarcas(sala.id, marcasServidor)
  const [autoMarcar, setAutoMarcar] = useState(leerAutoMarcar)
  const [verHistorial, setVerHistorial] = useState(false)

  const ultima = cartas.at(-1)
  const ultimaP = ultima ? porId.get(ultima.personaje_id) : undefined

  // Vibración corta cuando sale una carta nueva (no al cargar la pantalla)
  const vistas = useRef<number | null>(null)
  useEffect(() => {
    if (vistas.current !== null && cartas.length > vistas.current) navigator.vibrate?.(80)
    vistas.current = cartas.length
  }, [cartas.length])

  // Auto-marcar: pone frijolito en cada carta cantada que esté en mi tabla
  const procesadas = useRef(new Set<number>())
  const [intento, setIntento] = useState(0)
  const reintento = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    if (!autoMarcar) {
      procesadas.current.clear()
      return
    }
    const enTabla = new Set(tabla)
    for (const c of cartas) {
      if (procesadas.current.has(c.personaje_id) || !enTabla.has(c.personaje_id)) continue
      procesadas.current.add(c.personaje_id)
      void poner(c.personaje_id, true).then((ok) => {
        if (ok) return
        // Falló (p. ej. sin señal): se vuelve a intentar en unos segundos
        procesadas.current.delete(c.personaje_id)
        clearTimeout(reintento.current)
        reintento.current = setTimeout(() => setIntento((n) => n + 1), 3000)
      })
    }
  }, [autoMarcar, cartas, tabla, poner, intento])
  useEffect(() => () => clearTimeout(reintento.current), [])

  function cambiarAuto(v: boolean) {
    setAutoMarcar(v)
    guardarAutoMarcar(v)
  }

  // Ocultar el error de marcar después de unos segundos
  useEffect(() => {
    if (!error) return
    const t = setTimeout(limpiarError, 4000)
    return () => clearTimeout(t)
  }, [error, limpiarError])

  return (
    <div className="flex flex-col gap-3">
      {/* Última carta */}
      <button
        onClick={() => cartas.length > 0 && setVerHistorial(true)}
        className="flex items-center gap-3 rounded-2xl border-4 border-tinta bg-white p-2 text-left shadow moderna:glass moderna:anim-entrada moderna:rounded-3xl moderna:transition-transform moderna:duration-150 moderna:active:scale-[0.98]"
        aria-label="Ver cartas que ya salieron"
      >
        {ultimaP ? (
          <Carta
            key={ultima!.id}
            numero={ultimaP.numero}
            nombre={ultimaP.nombre}
            imagenUrl={urlPublica(ultimaP.imagen_path)}
            className="anim-carta w-24 shrink-0"
          />
        ) : (
          <div className="flex aspect-[3/4] w-24 shrink-0 items-center justify-center rounded-xl border-4 border-dashed border-tinta/30 text-3xl moderna:rounded-2xl moderna:border-2">
            🃏
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-tinta/60">
            {ultimaP ? 'Última carta' : 'Todavía no sale ninguna carta'}
          </p>
          {ultimaP && (
            <p key={ultima!.id} className="anim-carta truncate font-cartel text-3xl leading-tight text-rojo moderna:text-tinta">
              {ultimaP.nombre}
            </p>
          )}
          {cartas.length > 0 && (
            <p className="mt-1 font-semibold text-anil underline moderna:no-underline">
              Van {cartas.length} · ver todas ›
            </p>
          )}
        </div>
      </button>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-white/70 px-3 py-2 moderna:glass-suave moderna:rounded-2xl">
        <span className="text-sm font-semibold text-tinta/60">Se gana con:</span>
        <PatronMini n={sala.tamano_tabla} modo={sala.modo_victoria} />
      </div>

      {sala.estado === 'pausa' && (
        <p className="rounded-xl bg-mostaza px-4 py-3 text-center text-lg font-bold moderna:anim-entrada moderna:rounded-2xl moderna:border moderna:border-mostaza/50 moderna:bg-mostaza/25">
          ⏸️ Juego en pausa
        </p>
      )}

      <Tabla
        tabla={tabla}
        porId={porId}
        onTocar={alternar}
        encima={(id) => (marcas.has(id) ? <Frijolito /> : null)}
      />

      {error && (
        <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-2 text-center font-semibold text-rojo">
          {error}
        </p>
      )}

      {/* Auto-marcar */}
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-tinta/20 bg-white px-4 moderna:glass-suave moderna:rounded-3xl">
        <span>
          <span className="block text-lg font-bold">Auto-marcar</span>
          <span className="block text-sm text-tinta/60">Pone los frijolitos solito</span>
        </span>
        <input
          type="checkbox"
          checked={autoMarcar}
          onChange={(e) => cambiarAuto(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-9 w-16 shrink-0 rounded-full bg-tinta/25 transition-colors peer-checked:bg-verde peer-focus-visible:ring-4 peer-focus-visible:ring-anil/40 after:absolute after:top-1 after:left-1 after:h-7 after:w-7 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-7 moderna:bg-tinta/20 moderna:after:duration-300 moderna:after:ease-[cubic-bezier(.22,1,.36,1)] moderna:after:shadow-[0_2px_6px_rgb(0_0_0/0.25)]"
        />
      </label>

      {verHistorial && (
        <Historial cartas={cartas} porId={porId} onCerrar={() => setVerHistorial(false)} />
      )}
    </div>
  )
}

/** Todas las cartas que ya salieron, la más reciente primero. */
function Historial({
  cartas,
  porId,
  onCerrar,
}: {
  cartas: CartaCantada[]
  porId: Map<number, Personaje>
  onCerrar: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-black/60 sm:items-center sm:justify-center moderna:bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-label="Cartas que ya salieron"
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl bg-papel sm:rounded-3xl moderna:glass-fuerte moderna:anim-entrada moderna:rounded-t-[2rem] sm:moderna:rounded-[2rem]">
        <header className="flex items-center justify-between border-b-4 border-rojo px-5 py-3 moderna:border-b moderna:linea-vidrio">
          <h2 className="font-cartel text-2xl text-rojo moderna:text-tinta">Ya salieron ({cartas.length})</h2>
          <button
            onClick={onCerrar}
            className="flex h-12 w-12 items-center justify-center rounded-full text-3xl moderna:glass-boton moderna:text-2xl"
            aria-label="Cerrar"
          >
            ×
          </button>
        </header>
        <ul className="grid grid-cols-3 gap-2 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:grid-cols-4">
          {[...cartas].reverse().map((c) => {
            const p = porId.get(c.personaje_id)
            return (
              <li key={c.id}>
                <Carta numero={p?.numero ?? 0} nombre={p?.nombre ?? '…'} imagenUrl={urlPublica(p?.imagen_path)} />
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
