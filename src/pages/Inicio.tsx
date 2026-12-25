import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSesionAnonima } from '../hooks/useSesion'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import { guardarEntrada, limpiarCodigo, ultimoCodigo, ultimoNombre } from '../lib/preferencias'
import PapelPicado from '../components/PapelPicado'

export default function Inicio() {
  const sesion = useSesionAnonima()
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const codigoQR = limpiarCodigo(params.get('c') ?? '')

  const [codigo, setCodigo] = useState(() => codigoQR || limpiarCodigo(ultimoCodigo() ?? ''))
  const [nombre, setNombre] = useState(() => ultimoNombre() ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const anterior = { codigo: ultimoCodigo(), nombre: ultimoNombre() }
  const puedeReconectar =
    !codigoQR && !!anterior.codigo && !!anterior.nombre && anterior.codigo.length === 4

  async function entrar(c: string, n: string) {
    const cod = limpiarCodigo(c)
    const nom = n.trim()
    if (cod.length !== 4) return setError('El código tiene 4 letras.')
    if (!nom) return setError('Escribe tu nombre.')
    setOcupado(true)
    setError(null)
    const { error: err } = await supabase.rpc('unirse_sala', { p_codigo: cod, p_nombre: nom })
    setOcupado(false)
    if (err) return setError(mensajeError(err))
    guardarEntrada(cod, nom)
    navegar(`/sala/${cod}`)
  }

  const listo = sesion.estado === 'lista'

  return (
    <main className="min-h-dvh">
      <PapelPicado />
      <div className="mx-auto flex max-w-md flex-col gap-5 px-5 pt-6 pb-10">
        <header className="text-center">
          <h1 className="font-cartel text-5xl leading-tight text-rojo moderna:texto-degradado moderna:pb-1">Lotería Familiar</h1>
          <p className="mt-1 text-lg moderna:font-semibold moderna:text-tinta/70">¡Corre y se va!</p>
        </header>

        {puedeReconectar && (
          <button
            onClick={() => entrar(anterior.codigo!, anterior.nombre!)}
            disabled={!listo || ocupado}
            className="min-h-16 rounded-2xl border-4 border-tinta bg-mostaza px-4 text-left text-lg font-bold shadow disabled:opacity-60 moderna:glass-boton moderna:anim-entrada moderna:rounded-3xl"
          >
            ↩️ Volver a <span className="font-mono">{anterior.codigo}</span> como{' '}
            <strong>{anterior.nombre}</strong>
          </button>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void entrar(codigo, nombre)
          }}
          className="flex flex-col gap-4 rounded-2xl border-4 border-tinta bg-white p-5 shadow moderna:glass moderna:anim-entrada moderna:rounded-3xl"
        >
          <label className="flex flex-col gap-1">
            <span className="text-lg font-bold">Código de la sala</span>
            <input
              value={codigo}
              onChange={(e) => setCodigo(limpiarCodigo(e.target.value))}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={4}
              placeholder="TAMA"
              required
              className="min-h-16 rounded-xl border-2 border-tinta text-center font-mono text-4xl tracking-[0.4em] uppercase moderna:campo moderna:rounded-2xl"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-lg font-bold">Tu nombre</span>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={30}
              autoComplete="nickname"
              placeholder="Tía Rosa"
              required
              autoFocus={!!codigoQR}
              className="min-h-14 rounded-xl border-2 border-tinta px-3 text-2xl moderna:campo moderna:rounded-2xl"
            />
          </label>
          <button
            type="submit"
            disabled={!listo || ocupado}
            className="min-h-16 rounded-2xl bg-rojo text-2xl font-extrabold text-white shadow-lg disabled:opacity-60 moderna:boton-vivo"
          >
            {ocupado ? 'Entrando…' : listo ? '¡Entrar!' : 'Conectando…'}
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 text-lg font-semibold text-rojo">
            {error}
          </p>
        )}
        {sesion.estado === 'error' && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            No pudimos conectarnos: {sesion.mensaje}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 block min-h-12 w-full rounded-xl bg-rojo px-4 font-bold text-white moderna:boton-vivo"
            >
              🔄 Reintentar
            </button>
          </p>
        )}

        <Link to="/admin" className="mt-4 self-center px-4 py-3 text-sm text-tinta/60 underline">
          Soy el anfitrión
        </Link>
      </div>
    </main>
  )
}
