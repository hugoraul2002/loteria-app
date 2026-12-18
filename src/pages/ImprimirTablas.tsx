import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { minimoCartas, type Baraja } from '../lib/database.types'
import { useBaraja } from '../hooks/useBaraja'
import Tabla from '../components/Tabla'
import Carta from '../components/Carta'
import BarraCarga from '../components/BarraCarga'
import { urlPublica } from '../lib/supabase'
import { forzarClasica } from '../lib/apariencia'

// PLAN B para cuando falle el internet: tablas impresas en papel.
// Generar tablas aquí está bien porque NO es estado del juego (no se guarda ni se valida nada).

function mezclar<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** N tablas al azar, sin repetir cartas dentro de una tabla y sin tablas idénticas. */
function generarTablas(ids: number[], n: number, cantidad: number): number[][] {
  const vistas = new Set<string>()
  const tablas: number[][] = []
  for (let intentos = 0; tablas.length < cantidad && intentos < cantidad * 50; intentos++) {
    const t = mezclar(ids).slice(0, n * n)
    const firma = [...t].sort((x, y) => x - y).join(',')
    if (vistas.has(firma)) continue
    vistas.add(firma)
    tablas.push(t)
  }
  return tablas
}

export default function ImprimirTablas({ sesion }: { sesion: Session }) {
  const barajaId = Number(useParams().id)
  const [baraja, setBaraja] = useState<Baraja | null>(null)
  const [error, setError] = useState<string | null>(null)
  const datos = useBaraja(baraja ? baraja.id : null)

  const [cantidad, setCantidad] = useState(10)
  const [tamano, setTamano] = useState(4)
  const [conCantor, setConCantor] = useState(true)
  const [tablas, setTablas] = useState<number[][]>([])

  // Lo impreso va en papel blanco: esta página siempre se ve con la piel clásica.
  useEffect(() => forzarClasica(), [])

  useEffect(() => {
    supabase
      .from('barajas')
      .select('*')
      .eq('id', barajaId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (err) setError(mensajeError(err))
        else if (!data || data.owner_id !== sesion.user.id) setError('Esa baraja no es tuya.')
        else setBaraja(data)
      })
  }, [barajaId, sesion.user.id])

  const total = datos.personajes.length
  const alcanza = total >= minimoCartas(tamano)

  // Si no alcanzan las cartas para 4×4, bajar a 3×3
  useEffect(() => {
    if (datos.lista && total < minimoCartas(4) && tamano === 4) setTamano(3)
  }, [datos.lista, total, tamano])

  const regenerar = useCallback(() => {
    if (!alcanza) return setTablas([])
    setTablas(generarTablas(datos.personajes.map((p) => p.id), tamano, cantidad))
  }, [alcanza, datos.personajes, tamano, cantidad])

  useEffect(() => {
    if (datos.lista) regenerar()
  }, [datos.lista, regenerar])

  if (error) {
    return (
      <main className="p-10 text-center text-xl">
        <p className="font-semibold text-rojo">{error}</p>
        <Link to="/admin" className="mt-4 inline-block underline">
          ← Mis barajas
        </Link>
      </main>
    )
  }
  if (!baraja || !datos.lista) return <BarraCarga avance={datos.avance} texto="Preparando cartas…" />

  return (
    <div className="impresion">
      {/* Controles (no se imprimen) */}
      <div className="no-imprimir sticky top-0 z-10 border-b-4 border-rojo bg-papel/95 shadow backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-end gap-3 p-4">
          <Link to={`/admin/baraja/${baraja.id}`} className="min-h-12 self-center px-1 font-semibold underline">
            ← Volver
          </Link>
          <h1 className="font-cartel text-2xl text-rojo">Imprimir tablas</h1>
          <label className="flex flex-col text-sm font-bold">
            Tablas
            <input
              type="number"
              min={1}
              max={60}
              value={cantidad}
              onChange={(e) => setCantidad(Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
              className="min-h-12 w-24 rounded-xl border-2 border-tinta bg-white px-2 text-lg"
            />
          </label>
          <div className="flex flex-col text-sm font-bold">
            Tamaño
            <div className="flex gap-1">
              {[3, 4].map((t) => (
                <button
                  key={t}
                  onClick={() => setTamano(t)}
                  disabled={total < minimoCartas(t)}
                  className={`min-h-12 rounded-xl border-2 px-4 text-lg font-extrabold disabled:opacity-40 ${
                    tamano === t ? 'border-tinta bg-anil text-white' : 'border-tinta/30 bg-white'
                  }`}
                >
                  {t}×{t}
                </button>
              ))}
            </div>
          </div>
          <label className="flex min-h-12 items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={conCantor}
              onChange={(e) => setConCantor(e.target.checked)}
              className="h-5 w-5 accent-verde"
            />
            Cartas del cantor
          </label>
          <button onClick={regenerar} className="min-h-12 rounded-xl border-2 border-tinta bg-white px-3 font-bold">
            🔀 Otras tablas
          </button>
          <button
            onClick={() => window.print()}
            disabled={tablas.length === 0}
            className="ml-auto min-h-12 rounded-xl bg-verde px-5 text-lg font-extrabold text-white shadow disabled:opacity-50"
          >
            🖨️ Imprimir / Guardar PDF
          </button>
        </div>
        <p className="mx-auto max-w-5xl px-4 pb-3 text-sm text-tinta/70">
          Una tabla por hoja (tamaño carta). En la ventana de impresión puedes elegir “Guardar como PDF”. Activa
          “Gráficos de fondo” para que salgan los colores.
          {!alcanza && ` Se necesitan al menos ${minimoCartas(tamano)} cartas para tablas de ${tamano}×${tamano}.`}
        </p>
      </div>

      {/* Hojas */}
      <div className="flex flex-col items-center gap-6 py-6 print:block print:p-0">
        {tablas.map((t, i) => (
          <section key={i} className="hoja">
            <header className="mb-3 flex items-baseline justify-between border-b-4 border-rojo pb-1">
              <span className="font-cartel text-[22pt] text-rojo">Lotería Familiar</span>
              <span className="text-[12pt] font-bold">
                {baraja.nombre} · Tabla {i + 1}
              </span>
            </header>
            <Tabla tabla={t} porId={datos.porId} className="mx-auto w-[15.5cm] shadow-none" />
          </section>
        ))}

        {conCantor && alcanza && (
          <section className="hoja hoja-cantor">
            <header className="mb-3 flex items-baseline justify-between border-b-4 border-rojo pb-1">
              <span className="font-cartel text-[22pt] text-rojo">Cartas del cantor</span>
              <span className="text-[11pt]">Recórtalas, revuélvelas y cántalas una por una ✂️</span>
            </header>
            <div className="grid grid-cols-5 gap-[0.3cm]">
              {datos.personajes.map((p) => (
                <div key={p.id} className="break-inside-avoid">
                  <Carta numero={p.numero} nombre={p.nombre} imagenUrl={urlPublica(p.imagen_path)} />
                  {p.verso && <p className="mt-0.5 text-[7pt] leading-tight italic">{p.verso}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
