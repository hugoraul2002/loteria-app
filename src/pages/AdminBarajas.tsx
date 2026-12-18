import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { borrarCarpetaBaraja } from '../lib/imagenes'
import { minimoCartas, type Baraja, type Sala } from '../lib/database.types'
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
  const [salas, setSalas] = useState<Sala[]>([])

  // Salas que sigo teniendo abiertas (para volver a su pantalla)
  useEffect(() => {
    let activo = true
    supabase
      .from('salas')
      .select('*')
      .eq('anfitrion_id', userId)
      .eq('cerrada', false)
      .order('created_at', { ascending: false })
      .then(({ data }) => activo && data && setSalas(data))
    return () => {
      activo = false
    }
  }, [userId])

  async function crearSala(b: BarajaConConteo) {
    setOcupado(true)
    setError(null)
    // 4×4 si alcanzan las cartas; si no, 3×3. Se puede cambiar en el lobby.
    const tamano = b.cartas >= minimoCartas(4) ? 4 : 3
    const { data, error: err } = await supabase.rpc('crear_sala', {
      p_baraja_id: b.id,
      p_tamano: tamano,
      p_modo: 'llena',
    })
    setOcupado(false)
    if (err || !data) return setError(mensajeError(err))
    navegar(`/anfitrion/${data.codigo}`)
  }

  async function cerrarSala(id: number) {
    const { error: err } = await supabase.rpc('cerrar_sala', { p_sala_id: id })
    if (err) return setError(mensajeError(err))
    setSalas((ss) => ss.filter((s) => s.id !== id))
  }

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
          className="flex flex-col gap-3 rounded-2xl border-4 border-tinta bg-white p-4 sm:flex-row sm:items-end moderna:glass moderna:anim-entrada moderna:rounded-3xl"
        >
          <label className="flex flex-1 flex-col gap-1">
            <span className="font-bold">Nueva baraja</span>
            <input
              value={nombreNueva}
              onChange={(e) => setNombreNueva(e.target.value)}
              maxLength={60}
              placeholder="Familia López 2026"
              className="min-h-12 rounded-xl border-2 border-tinta px-3 text-lg moderna:campo"
            />
          </label>
          <button
            type="submit"
            disabled={ocupado || !nombreNueva.trim()}
            className="min-h-12 rounded-xl bg-rojo px-5 text-lg font-extrabold text-white shadow disabled:opacity-50 moderna:boton-vivo"
          >
            + Crear
          </button>
        </form>

        {import.meta.env.DEV && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-anil bg-anil/5 p-3 moderna:rounded-3xl moderna:border-anil/40">
            <button
              onClick={crearPrueba}
              disabled={ocupado}
              className="min-h-12 rounded-xl bg-anil px-4 font-bold text-white disabled:opacity-50 moderna:boton-vivo"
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

        {salas.length > 0 && (
          <section className="flex flex-col gap-2 rounded-2xl border-4 border-verde bg-white p-4 moderna:glass moderna:anim-entrada moderna:rounded-3xl moderna:outline-2 moderna:outline-verde/50">
            <h2 className="text-lg font-extrabold">Salas abiertas</h2>
            {salas.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-2xl font-black tracking-widest text-rojo moderna:font-sans moderna:font-extrabold">{s.codigo}</span>
                <span className="flex-1 text-tinta/70">
                  {barajas?.find((b) => b.id === s.baraja_id)?.nombre ?? ''} · {s.estado} · ronda {s.ronda}
                </span>
                <Link
                  to={`/anfitrion/${s.codigo}`}
                  className="flex min-h-12 items-center rounded-xl bg-verde px-4 font-bold text-white moderna:boton-vivo"
                >
                  📺 Abrir pantalla
                </Link>
                <button onClick={() => cerrarSala(s.id)} className="min-h-12 px-2 font-semibold text-rojo underline">
                  Cerrar
                </button>
              </div>
            ))}
          </section>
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
              className="flex flex-wrap items-center gap-3 rounded-2xl border-4 border-tinta bg-white p-4 moderna:glass moderna:anim-entrada moderna:rounded-3xl"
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
                className="flex min-h-12 items-center rounded-xl bg-anil px-4 font-bold text-white moderna:boton-vivo"
              >
                Editar cartas
              </Link>
              <button
                onClick={() => crearSala(b)}
                disabled={ocupado || b.cartas < minimoCartas(3)}
                title={b.cartas < minimoCartas(3) ? `Se necesitan al menos ${minimoCartas(3)} cartas` : undefined}
                className="min-h-12 rounded-xl bg-verde px-4 font-bold text-white disabled:opacity-40 moderna:boton-vivo"
              >
                🎲 Crear sala
              </button>
              {porBorrar === b.id ? (
                <span className="flex items-center gap-2">
                  <button
                    onClick={() => borrar(b.id)}
                    disabled={ocupado}
                    className="min-h-12 rounded-xl bg-rojo px-3 font-bold text-white moderna:boton-vivo"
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
