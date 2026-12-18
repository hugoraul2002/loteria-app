import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useApariencia } from '../hooks/useApariencia'
import { cambiarModo, cambiarSkin, type ModoColor, type Skin } from '../lib/apariencia'

const SKINS: { valor: Skin; nombre: string; detalle: string }[] = [
  { valor: 'clasica', nombre: 'Clásica', detalle: 'Lotería tradicional' },
  { valor: 'moderna', nombre: 'Moderna', detalle: 'Vidrio, claro u oscuro' },
]

const MODOS: { valor: ModoColor; nombre: string }[] = [
  { valor: 'sistema', nombre: 'Automático' },
  { valor: 'claro', nombre: 'Claro' },
  { valor: 'oscuro', nombre: 'Oscuro' },
]

/**
 * Botón discreto (arriba a la derecha, en todas las pantallas) para elegir la apariencia:
 * piel clásica o moderna y, en la moderna, modo claro / oscuro / automático.
 * Es una preferencia de este dispositivo; no cambia nada del juego.
 */
export default function SelectorApariencia() {
  const { pathname } = useLocation()
  const { skin, modo } = useApariencia()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  // Cerrar con Escape o tocando fuera; al abrir, enfocar la opción elegida.
  useEffect(() => {
    if (!abierto) return
    panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    const alTecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setAbierto(false)
      boton.current?.focus()
    }
    const alTocar = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false)
    }
    window.addEventListener('keydown', alTecla)
    window.addEventListener('pointerdown', alTocar)
    return () => {
      window.removeEventListener('keydown', alTecla)
      window.removeEventListener('pointerdown', alTocar)
    }
  }, [abierto])

  // Cambiar de pantalla cierra el menú
  useEffect(() => setAbierto(false), [pathname])

  // La hoja para imprimir siempre es clásica (papel blanco): ahí no hace falta el selector.
  if (pathname.endsWith('/imprimir')) return null
  // En la TV del anfitrión, el botón casi no se nota hasta que lo usas.
  const enTV = pathname.startsWith('/anfitrion/')

  return (
    <div ref={caja} className="fixed top-[env(safe-area-inset-top,0px)] right-2 z-[45] print:hidden">
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        aria-label="Apariencia: cambiar estilo y colores"
        title="Apariencia"
        className={`group flex h-12 w-12 items-center justify-center transition-opacity ${
          enTV && !abierto ? 'opacity-40 hover:opacity-100 focus-visible:opacity-100' : ''
        }`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-tinta bg-papel text-tinta shadow-md moderna:glass moderna:transition-transform moderna:duration-200 moderna:group-active:scale-95">
          <IconoPaleta />
        </span>
      </button>

      {abierto && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Apariencia"
          className="anim-menu absolute top-13 right-0 flex w-[min(21rem,calc(100vw-1rem))] flex-col gap-4 rounded-2xl border-4 border-tinta bg-papel p-4 text-tinta shadow-2xl moderna:glass-fuerte moderna:rounded-3xl"
        >
          <p className="font-cartel text-2xl text-rojo moderna:text-tinta">Apariencia</p>

          <div>
            <p className="mb-2 font-bold">Estilo</p>
            <div role="radiogroup" aria-label="Estilo" className="grid grid-cols-2 gap-2">
              {SKINS.map((s) => {
                const activo = skin === s.valor
                return (
                  <button
                    key={s.valor}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => cambiarSkin(s.valor)}
                    className={`flex min-h-14 flex-col items-center gap-1.5 rounded-xl border-4 p-2 text-center ${
                      activo
                        ? 'border-tinta bg-rojo text-white moderna:boton-vivo moderna:border-0 moderna:bg-anil'
                        : 'border-tinta/30 bg-white moderna:glass-boton'
                    } moderna:rounded-2xl`}
                  >
                    <Muestra skin={s.valor} />
                    <span className="text-lg leading-tight font-extrabold">{s.nombre}</span>
                    <span className={`text-xs leading-tight font-semibold ${activo ? 'text-white/85' : 'text-tinta/60'}`}>
                      {s.detalle}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {skin === 'moderna' ? (
            <div>
              <p className="mb-2 font-bold">Colores</p>
              <div role="radiogroup" aria-label="Modo de color" className="grid grid-cols-3 gap-2">
                {MODOS.map((m) => {
                  const activo = modo === m.valor
                  return (
                    <button
                      key={m.valor}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      onClick={() => cambiarModo(m.valor)}
                      className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-sm font-bold ${
                        activo ? 'boton-vivo bg-anil text-white' : 'glass-boton'
                      }`}
                    >
                      <IconoModo modo={m.valor} />
                      {m.nombre}
                    </button>
                  )
                })}
              </div>
              {modo === 'sistema' && (
                <p className="mt-2 text-sm text-tinta/70">Sigue el modo claro u oscuro de este dispositivo.</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-tinta/70">El estilo Moderna tiene modo claro y oscuro.</p>
          )}

          <p className="text-xs text-tinta/60">Se guarda solo en este dispositivo. No cambia nada del juego.</p>
        </div>
      )}
    </div>
  )
}

/** Mini vista previa de cada estilo (colores fijos: deben verse igual en cualquier piel). */
function Muestra({ skin }: { skin: Skin }) {
  if (skin === 'clasica') {
    return (
      <span
        aria-hidden="true"
        className="flex h-9 w-16 items-center justify-center gap-1 rounded-md border-2"
        style={{ backgroundColor: '#fbf3e0', borderColor: '#2a1a12' }}
      >
        {['#c8102e', '#e0a526', '#1f8a4c', '#e4007c'].map((c) => (
          <span key={c} className="h-3 w-2.5" style={{ backgroundColor: c }} />
        ))}
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      className="relative flex h-9 w-16 items-center justify-center overflow-hidden rounded-xl"
      style={{ background: 'linear-gradient(135deg, #f9a8d4, #a5b4fc 55%, #5eead4)' }}
    >
      <span
        className="h-5 w-11 rounded-full border"
        style={{ backgroundColor: 'rgb(255 255 255 / 0.55)', borderColor: 'rgb(255 255 255 / 0.9)' }}
      />
    </span>
  )
}

function IconoPaleta() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        strokeLinejoin="round"
        d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3Z"
      />
      <circle cx="7.5" cy="11" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="10" cy="7" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="7" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}

function IconoModo({ modo }: { modo: ModoColor }) {
  const comun = { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true } as const
  if (modo === 'claro') {
    return (
      <svg {...comun} strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    )
  }
  if (modo === 'oscuro') {
    return (
      <svg {...comun} strokeLinejoin="round">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
      </svg>
    )
  }
  return (
    <svg {...comun}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" stroke="none" />
    </svg>
  )
}
