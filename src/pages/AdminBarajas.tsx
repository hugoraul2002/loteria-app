import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { borrarCarpetaBaraja } from '../lib/imagenes'
import { minimoCartas, type Baraja } from '../lib/database.types'
import { EncabezadoAdmin } from '../components/AdminLayout'

type BarajaConConteo = Baraja & { cartas: number }

export default function AdminBarajas({ sesion }: { sesion: Session }) {
  const userId = sesion.user.id
  const navegar = useNavigate()
  const [barajas, setBarajas] = useState<BarajaConConteo[] | null>(null)
  const [nombreNueva, setNombreNueva] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [porBorrar, setPorBorrar] = useState<number | null>(null)
  const [avancePrueba, setAvancePrueba] = useState<string | null>(null)

  async function crearPrueba() {
    setOcupado(true)
    setError(null)
    try {
      // Se importa solo al usarlo, para no inflar la app
      const { crearBarajaDePrueba } = await import('../lib/datosPrueba')
      const id = await crearBarajaDePrueba(userId, setAvancePrueba)
      navegar(`/admin/baraja/${id}`)
    } catch (err) {
      setError(mensajeError(err))
      setAvancePrueba(null)
      setOcupado(false)
    }
  }

  useEffect(() => {
    let activo = true
    async function cargar() {
      // Cualquiera puede LEER barajas: filtramos las mías.
      const { data, error: err } = await supabase
        .from('barajas')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false })
      if (!activo) return
      if (err) return setError(mensajeError(err))

      const ids = data.map((b) => b.id)
      const conteo = new Map<number, number>()
      if (ids.length) {
        const { data: ps, error: e2 } = await supabase
          .from('personajes')
          .select('baraja_id')
          .in('baraja_id', ids)
        if (e2) return activo && setError(mensajeError(e2))
        for (const p of ps) conteo.set(p.baraja_id, (conteo.get(p.baraja_id) ?? 0) + 1)
      }
      if (activo) setBarajas(data.map((b) => ({ ...b, cartas: conteo.get(b.id) ?? 0 })))
    }
    void cargar()
    return () => {
      activo = false
    }
  }, [userId])

  async function crear(e: React.FormEvent) {
    e.preventDefault()
    const nombre = nombreNueva.trim()
    if (!nombre) return
    setOcupado(true)
    setError(null)
    const { data, error: err } = await supabase.from('barajas').insert({ nombre }).select().single()
    setOcupado(false)
    if (err) return setError(mensajeError(err))
    navegar(`/admin/baraja/${data.id}`)
  }

  async function borrar(id: number) {
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.from('barajas').delete().eq('id', id)
    setOcupado(false)
    setPorBorrar(null)
    if (err) return setError(mensajeError(err))
    await borrarCarpetaBaraja(userId, id)
    setBarajas((bs) => bs?.filter((b) => b.id !== id) ?? null)
  }

  return (
    <div className="min-h-dvh pb-10">
      <EncabezadoAdmin sesion={sesion} titulo={<h1 className="text-xl font-extrabold">Mis barajas</h1>} />

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-4">
        <form
          onSubmit={crear}
          className="flex flex-col gap-3 rounded-2xl border-4 border-tinta bg-white p-4 sm:flex-row sm:items-end"
        >
          <label className="flex flex-1 flex-col gap-1">
            <span className="font-bold">Nueva baraja</span>
            <input
              value={nombreNueva}
              onChange={(e) => setNombreNueva(e.target.value)}
              maxLength={60}
              placeholder="Familia López 2026"
              className="min-h-12 rounded-xl border-2 border-tinta px-3 text-lg"
            />
          </label>
          <button
            type="submit"
            disabled={ocupado || !nombreNueva.trim()}
            className="min-h-12 rounded-xl bg-rojo px-5 text-lg font-extrabold text-white shadow disabled:opacity-50"
          >
            + Crear
          </button>
        </form>

        {import.meta.env.DEV && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-anil bg-anil/5 p-3">
            <button
              onClick={crearPrueba}
              disabled={ocupado}
              className="min-h-12 rounded-xl bg-anil px-4 font-bold text-white disabled:opacity-50"
            >
              🧪 Crear baraja de prueba (30 cartas)
            </button>
            <span className="text-sm text-tinta/70">
              {avancePrueba ?? 'Solo en desarrollo: cartas con imagen, número y verso.'}
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            {error}
          </p>
        )}

        {barajas === null && !error && <p className="text-center text-lg">Cargando barajas…</p>}
        {barajas?.length === 0 && (
          <p className="text-center text-lg text-tinta/70">
            Todavía no tienes barajas. Crea la primera arriba. 👆
          </p>
        )}

        <ul className="flex flex-col gap-3">
          {barajas?.map((b) => (
            <li
              key={b.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border-4 border-tinta bg-white p-4"
            >
              <Link to={`/admin/baraja/${b.id}`} className="min-w-0 flex-1">
                <p className="truncate font-cartel text-2xl">{b.nombre}</p>
                <p className={b.cartas < minimoCartas(3) ? 'font-semibold text-rojo' : 'text-verde'}>
                  {b.cartas} {b.cartas === 1 ? 'carta' : 'cartas'}
                  {b.cartas < minimoCartas(3) && ` · faltan ${minimoCartas(3) - b.cartas} para jugar`}
                </p>
              </Link>
              <Link
                to={`/admin/baraja/${b.id}`}
                className="flex min-h-12 items-center rounded-xl bg-anil px-4 font-bold text-white"
              >
                Editar cartas
              </Link>
              {porBorrar === b.id ? (
                <span className="flex items-center gap-2">
                  <button
                    onClick={() => borrar(b.id)}
                    disabled={ocupado}
                    className="min-h-12 rounded-xl bg-rojo px-3 font-bold text-white"
                  >
                    Sí, borrar todo
                  </button>
                  <button onClick={() => setPorBorrar(null)} className="min-h-12 px-2 underline">
                    No
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => setPorBorrar(b.id)}
                  className="min-h-12 rounded-xl px-3 font-semibold text-rojo underline"
                  aria-label={`Borrar ${b.nombre}`}
                >
                  🗑️
                </button>
              )}
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
