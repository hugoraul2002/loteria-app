import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/errores'

type EstadoSesion =
  | { estado: 'cargando' }
  | { estado: 'lista'; sesion: Session }
  | { estado: 'error'; mensaje: string }

// Una sola promesa compartida: evita crear dos usuarios anónimos si el efecto corre dos veces.
let entrandoAnonimo: Promise<Session> | null = null

async function asegurarSesion(): Promise<Session> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  if (data.session) return data.session
  entrandoAnonimo ??= supabase.auth.signInAnonymously()
    .then(({ data: d, error: e }) => {
      if (e || !d.session) throw e ?? new Error('No se pudo iniciar sesión')
      return d.session
    })
    .finally(() => {
      entrandoAnonimo = null
    })
  return entrandoAnonimo
}

/**
 * Garantiza que haya una sesión: si no existe, entra de forma anónima.
 * La sesión queda guardada en el navegador, así el jugador "es el mismo" al volver.
 */
export function useSesionAnonima(): EstadoSesion {
  const [estado, setEstado] = useState<EstadoSesion>({ estado: 'cargando' })

  useEffect(() => {
    let activo = true
    asegurarSesion().then(
      (sesion) => activo && setEstado({ estado: 'lista', sesion }),
      (e: unknown) => activo && setEstado({ estado: 'error', mensaje: mensajeError(e) }),
    )
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, sesion) => {
      if (activo && sesion) setEstado({ estado: 'lista', sesion })
    })
    return () => {
      activo = false
      sub.subscription.unsubscribe()
    }
  }, [])

  return estado
}

export const esAdmin = (s: Session | null): s is Session =>
  !!s && !s.user.is_anonymous && !!s.user.email

/**
 * Sesión del administrador (con correo). No crea sesiones anónimas.
 * `sesion` es null si no hay nadie o si la sesión actual es de un jugador anónimo.
 */
export function useSesionAdmin(): { cargando: boolean; sesion: Session | null } {
  const [cargando, setCargando] = useState(true)
  const [sesion, setSesion] = useState<Session | null>(null)

  useEffect(() => {
    let activo = true
    supabase.auth.getSession().then(({ data }) => {
      if (!activo) return
      setSesion(esAdmin(data.session) ? data.session : null)
      setCargando(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => {
      if (!activo) return
      setSesion(esAdmin(s) ? s : null)
      setCargando(false)
    })
    return () => {
      activo = false
      sub.subscription.unsubscribe()
    }
  }, [])

  return { cargando, sesion }
}
