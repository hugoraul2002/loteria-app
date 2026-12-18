import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import PapelPicado from '../components/PapelPicado'

const CLAVE_CORREO = 'loteria.admin.correo'

function leerCorreo(): string {
  try {
    return localStorage.getItem(CLAVE_CORREO) ?? ''
  } catch {
    return ''
  }
}

export default function AdminLogin() {
  const [correo, setCorreo] = useState(leerCorreo)
  const [contrasena, setContrasena] = useState('')
  const [verContrasena, setVerContrasena] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    const limpio = correo.trim().toLowerCase()
    const { error: err } = await supabase.auth.signInWithPassword({
      email: limpio,
      password: contrasena,
    })
    setOcupado(false)
    if (err) return setError(mensajeError(err))
    try {
      localStorage.setItem(CLAVE_CORREO, limpio)
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
    // useSesionAdmin detecta la nueva sesión y muestra el panel.
  }

  return (
    <main className="min-h-dvh">
      <PapelPicado />
      <div className="mx-auto flex max-w-md flex-col gap-6 px-5 py-8">
        <div className="text-center">
          <h1 className="font-cartel text-4xl text-rojo moderna:texto-degradado moderna:pb-1">Anfitrión</h1>
          <p className="mt-2 text-lg">Entra para armar la baraja y crear salas.</p>
        </div>

        <form onSubmit={entrar} className="flex flex-col gap-4 rounded-2xl border-4 border-tinta bg-white p-5 moderna:glass moderna:anim-entrada moderna:rounded-3xl">
          <label className="flex flex-col gap-1">
            <span className="font-bold">Correo electrónico</span>
            <input
              type="email"
              autoComplete="username"
              inputMode="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
              className="min-h-12 rounded-xl border-2 border-tinta px-3 text-lg moderna:campo"
              placeholder="tucorreo@ejemplo.com"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-bold">Contraseña</span>
            <div className="flex gap-2">
              <input
                type={verContrasena ? 'text' : 'password'}
                autoComplete="current-password"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                required
                className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-tinta px-3 text-lg moderna:campo"
              />
              <button
                type="button"
                onClick={() => setVerContrasena((v) => !v)}
                className="min-h-12 min-w-12 rounded-xl border-2 border-tinta px-3 font-semibold moderna:glass-boton"
                aria-label={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {verContrasena ? '🙈' : '👁️'}
              </button>
            </div>
          </label>
          <button
            type="submit"
            disabled={ocupado}
            className="min-h-14 rounded-xl bg-rojo text-xl font-extrabold text-white shadow disabled:opacity-60 moderna:boton-vivo"
          >
            {ocupado ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            {error}
          </p>
        )}

        <Link to="/" className="text-center font-semibold underline">
          ← Volver al inicio
        </Link>
      </div>
    </main>
  )
}
