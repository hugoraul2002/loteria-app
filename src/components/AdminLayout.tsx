import type { Session } from '@supabase/supabase-js'
import { Link, useNavigate } from 'react-router-dom'
import { useSesionAdmin } from '../hooks/useSesion'
import { supabase } from '../lib/supabase'
import AdminLogin from '../pages/AdminLogin'
import PapelPicado from './PapelPicado'

/** Muestra el login si no hay sesión de administrador; si la hay, renderiza la página. */
export function RequiereAdmin({ children }: { children: (sesion: Session) => React.ReactNode }) {
  const { cargando, sesion } = useSesionAdmin()
  if (cargando) {
    return <p className="p-10 text-center text-xl font-semibold">Cargando…</p>
  }
  if (!sesion) return <AdminLogin />
  return <>{children(sesion)}</>
}

export function EncabezadoAdmin({ sesion, titulo }: { sesion: Session; titulo: React.ReactNode }) {
  const navegar = useNavigate()
  async function salir() {
    await supabase.auth.signOut()
    navegar('/admin')
  }
  return (
    <header>
      <PapelPicado />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 pt-3 pb-2">
        <Link to="/admin" className="font-cartel text-xl text-rojo moderna:texto-degradado" title="Mis barajas">
          Lotería Familiar
        </Link>
        <span className="text-tinta/40">/</span>
        <div className="min-w-0 flex-1">{titulo}</div>
        <span className="hidden truncate text-sm text-tinta/60 sm:inline">{sesion.user.email}</span>
        <button onClick={salir} className="min-h-12 rounded-xl px-3 font-semibold underline moderna:glass-boton moderna:px-4 moderna:no-underline">
          Salir
        </button>
      </div>
    </header>
  )
}
