import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useParams } from 'react-router-dom'
import { supabase, urlPublica } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import {
  minimoCartas,
  recomendadoCartas,
  type Baraja,
  type Personaje,
} from '../lib/database.types'
import { EncabezadoAdmin } from '../components/AdminLayout'
import Carta from '../components/Carta'
import EditorCarta from '../components/EditorCarta'
import ImportarFotos from '../components/ImportarFotos'

/** El número libre más pequeño (rellena huecos si se borró una carta). */
function siguienteNumero(ps: Personaje[]): number {
  const usados = new Set(ps.map((p) => p.numero))
  let n = 1
  while (usados.has(n)) n++
  return n
}

export default function AdminBaraja({ sesion }: { sesion: Session }) {
  const { id } = useParams()
  const barajaId = Number(id)
  const userId = sesion.user.id

  const [baraja, setBaraja] = useState<Baraja | null>(null)
  const [personajes, setPersonajes] = useState<Personaje[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<Personaje | 'nueva' | null>(null)
  const [nombre, setNombre] = useState('')
  const [guardandoNombre, setGuardandoNombre] = useState(false)

  useEffect(() => {
    let activo = true
    async function cargar() {
      const [b, p] = await Promise.all([
        supabase.from('barajas').select('*').eq('id', barajaId).maybeSingle(),
        supabase.from('personajes').select('*').eq('baraja_id', barajaId).order('numero'),
      ])
      if (!activo) return
      if (b.error || p.error) setError(mensajeError(b.error ?? p.error))
      else if (!b.data) setError('Esa baraja no existe.')
      else if (b.data.owner_id !== userId) setError('Esa baraja no es tuya.')
      else {
        setBaraja(b.data)
        setNombre(b.data.nombre)
        setPersonajes(p.data)
      }
      setCargando(false)
    }
    void cargar()
    return () => {
      activo = false
    }
  }, [barajaId, userId])

  async function guardarNombre() {
    const limpio = nombre.trim()
    if (!baraja || !limpio || limpio === baraja.nombre) return setNombre(baraja?.nombre ?? '')
    setGuardandoNombre(true)
    const { data, error: err } = await supabase
      .from('barajas')
      .update({ nombre: limpio })
      .eq('id', baraja.id)
      .select()
      .single()
    setGuardandoNombre(false)
    if (err) {
      setError(mensajeError(err))
      setNombre(baraja.nombre)
    } else setBaraja(data)
  }

  const alGuardado = useCallback((p: Personaje) => {
    setPersonajes((ps) =>
      [...ps.filter((x) => x.id !== p.id), p].sort((a, b) => a.numero - b.numero),
    )
  }, [])
  const alBorrado = useCallback((pid: number) => {
    setPersonajes((ps) => ps.filter((x) => x.id !== pid))
  }, [])
  const cerrarEditor = useCallback(() => setEditando(null), [])

  const total = personajes.length
  const sinFoto = useMemo(() => personajes.filter((p) => !p.imagen_path).length, [personajes])
  const sinVerso = useMemo(() => personajes.filter((p) => !p.verso).length, [personajes])

  if (cargando) return <p className="p-10 text-center text-xl font-semibold">Cargando baraja…</p>

  if (!baraja) {
    return (
      <div className="min-h-dvh">
        <EncabezadoAdmin sesion={sesion} titulo="Baraja" />
        <div className="mx-auto max-w-md p-6 text-center">
          <p className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">{error}</p>
          <Link to="/admin" className="mt-4 inline-block font-semibold underline">
            ← Mis barajas
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh pb-28">
      <EncabezadoAdmin
        sesion={sesion}
        titulo={
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={guardarNombre}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            maxLength={60}
            disabled={guardandoNombre}
            aria-label="Nombre de la baraja"
            title="Toca para cambiar el nombre"
            className="min-h-12 w-full rounded-xl border-2 border-transparent bg-transparent px-2 text-xl font-extrabold hover:border-tinta/30 focus:border-tinta focus:bg-white moderna:border moderna:hover:border-tinta/15 moderna:focus:border-anil dark:focus:bg-white/10"
          />
        }
      />

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-2">
        <Contador total={total} sinFoto={sinFoto} sinVerso={sinVerso} />
        <ImportarFotos userId={userId} barajaId={baraja.id} personajes={personajes} onCreada={alGuardado} />
        {total >= minimoCartas(3) && (
          <Link
            to={`/admin/baraja/${baraja.id}/imprimir`}
            className="flex min-h-12 items-center justify-center gap-2 self-start rounded-xl border-4 border-tinta bg-white px-4 font-bold shadow moderna:glass-boton moderna:rounded-2xl"
          >
            🖨️ Imprimir tablas (plan B sin internet)
          </Link>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            {error}
          </p>
        )}

        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7">
          <li>
            <button
              onClick={() => setEditando('nueva')}
              className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-xl border-4 border-dashed border-tinta/40 bg-white/50 font-bold text-tinta/70 hover:border-rojo hover:text-rojo moderna:rounded-[1.4rem] moderna:border-2 moderna:border-tinta/20 moderna:bg-white/35 moderna:transition-colors dark:bg-white/5 moderna:hover:border-anil moderna:hover:text-anil"
            >
              <span className="text-5xl leading-none">+</span>
              <span>Agregar</span>
            </button>
          </li>
          {personajes.map((p) => (
            <li key={p.id}>
              <button
                onClick={() => setEditando(p)}
                className="relative block w-full text-left transition-transform hover:-translate-y-1 moderna:duration-200 moderna:ease-out"
                aria-label={`Editar ${p.nombre}`}
              >
                <Carta numero={p.numero} nombre={p.nombre} imagenUrl={urlPublica(p.imagen_path)} />
                {!p.verso && (
                  <span
                    className="absolute top-1 right-1 rounded-full bg-mostaza px-2 text-xs font-bold moderna:top-2 moderna:right-2 moderna:text-[#1c1300] moderna:shadow-sm"
                    title="Sin verso"
                  >
                    sin verso
                  </span>
                )}
                {p.audio_path && (
                  <span
                    className="absolute right-1 bottom-[22%] rounded-full bg-verde px-2 py-0.5 text-sm text-white shadow moderna:right-2"
                    title="Tiene audio grabado"
                  >
                    🔊
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </main>

      {/* Botón flotante para agregar en el teléfono */}
      <button
        onClick={() => setEditando('nueva')}
        className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 min-h-14 rounded-full bg-rojo px-6 text-lg font-extrabold text-white shadow-xl sm:hidden moderna:boton-vivo"
      >
        + Agregar carta
      </button>

      {editando && (
        <EditorCarta
          userId={userId}
          barajaId={baraja.id}
          personaje={editando === 'nueva' ? null : editando}
          numeroSugerido={siguienteNumero(personajes)}
          onCerrar={cerrarEditor}
          onGuardado={alGuardado}
          onBorrado={alBorrado}
        />
      )}
    </div>
  )
}

function Contador({ total, sinFoto, sinVerso }: { total: number; sinFoto: number; sinVerso: number }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-4 border-tinta bg-white p-4 moderna:glass moderna:anim-entrada moderna:rounded-3xl">
      <p className="text-2xl font-extrabold">
        {total} {total === 1 ? 'carta' : 'cartas'}
        {total > 0 && (sinFoto > 0 || sinVerso > 0) && (
          <span className="ml-2 text-base font-semibold text-tinta/60">
            ({[sinFoto && `${sinFoto} sin foto`, sinVerso && `${sinVerso} sin verso`].filter(Boolean).join(', ')})
          </span>
        )}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {[3, 4].map((n) => {
          const min = minimoCartas(n)
          const rec = recomendadoCartas(n)
          const estado = total < min ? 'falta' : total < rec ? 'justo' : 'bien'
          const estilos = {
            falta: 'bg-rojo/10 text-rojo',
            justo: 'bg-mostaza/20 text-tinta',
            bien: 'bg-verde/10 text-verde',
          }[estado]
          return (
            <p key={n} className={`rounded-xl px-3 py-2 font-semibold ${estilos}`}>
              {estado === 'falta' && '⚠️ '}
              {estado === 'justo' && '👍 '}
              {estado === 'bien' && '✅ '}
              Tablas {n}×{n}:{' '}
              {estado === 'falta'
                ? `faltan ${min - total} (mínimo ${min})`
                : estado === 'justo'
                  ? `ya se puede jugar; se recomiendan ${rec}+ para que las tablas no se parezcan`
                  : `¡perfecto! (${rec}+ recomendadas)`}
            </p>
          )
        })}
      </div>
    </section>
  )
}
