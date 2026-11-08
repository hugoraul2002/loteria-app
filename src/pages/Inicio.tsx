import { Link } from 'react-router-dom'
import { useSesionAnonima } from '../hooks/useSesion'

export default function Inicio() {
  const s = useSesionAnonima()

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="w-full rounded-2xl border-8 border-rojo bg-white p-6 shadow-lg">
        <p className="text-left font-cartel text-2xl text-rojo">1</p>
        <h1 className="font-cartel text-5xl leading-tight text-tinta">Lotería Familiar</h1>
        <p className="mt-2 text-lg">¡Corre y se va!</p>
      </div>

      {s.estado === 'cargando' && <p className="text-xl font-semibold">Conectando…</p>}

      {s.estado === 'lista' && (
        <div className="rounded-xl bg-verde px-6 py-4 text-white">
          <p className="text-2xl font-extrabold">✅ Conectado</p>
          <p className="mt-1 text-sm opacity-90">
            Sesión {s.sesion.user.is_anonymous ? 'anónima' : 'con correo'} ·{' '}
            {s.sesion.user.id.slice(0, 8)}
          </p>
        </div>
      )}

      {s.estado === 'error' && (
        <div className="rounded-xl bg-rojo px-6 py-4 text-white">
          <p className="text-2xl font-extrabold">❌ Sin conexión</p>
          <p className="mt-1 text-sm">{s.mensaje}</p>
          <p className="mt-2 text-sm">
            ¿Activaste “Allow anonymous sign-ins” en Supabase → Authentication?
          </p>
        </div>
      )}

      <Link to="/admin" className="mt-6 min-h-12 px-4 py-3 text-sm text-tinta/60 underline">
        Soy el anfitrión
      </Link>
    </main>
  )
}
