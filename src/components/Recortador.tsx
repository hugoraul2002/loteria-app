import { useCallback, useEffect, useRef, useState } from 'react'
import type { Recorte } from '../lib/imagenes'

type Props = {
  img: HTMLImageElement
  onCambio: (r: Recorte) => void
}

const ZOOM_MAX = 4

/**
 * Recorte cuadrado: arrastra para mover, desliza (o pellizca / rueda del ratón) para acercar.
 * Por defecto centrado y mostrando el mayor cuadrado posible.
 */
export default function Recortador({ img, onCambio }: Props) {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const base = Math.min(w, h)

  const cajaRef = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState(280) // lado del visor en px de pantalla
  const [zoom, setZoom] = useState(1)
  const [centro, setCentro] = useState({ x: w / 2, y: h / 2 })

  const lado = base / zoom
  const limitar = useCallback(
    (c: { x: number; y: number }, l: number) => ({
      x: Math.min(Math.max(c.x, l / 2), w - l / 2),
      y: Math.min(Math.max(c.y, l / 2), h - l / 2),
    }),
    [w, h],
  )

  // Reiniciar al cambiar de imagen
  useEffect(() => {
    setZoom(1)
    setCentro({ x: w / 2, y: h / 2 })
  }, [img, w, h])

  useEffect(() => {
    const c = limitar(centro, lado)
    onCambio({ x: c.x - lado / 2, y: c.y - lado / 2, lado })
  }, [centro, lado, limitar, onCambio])

  useEffect(() => {
    const el = cajaRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => e && setVista(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const cambiarZoom = useCallback(
    (z: number) => {
      const nuevo = Math.min(Math.max(z, 1), ZOOM_MAX)
      setZoom(nuevo)
      setCentro((c) => limitar(c, base / nuevo))
    },
    [base, limitar],
  )

  // Arrastre y pellizco con Pointer Events
  const punteros = useRef(new Map<number, { x: number; y: number }>())
  const distInicial = useRef<{ d: number; z: number } | null>(null)
  const escala = vista / lado

  function distancia() {
    const [a, b] = [...punteros.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  function alBajar(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (punteros.current.size === 2) distInicial.current = { d: distancia(), z: zoom }
  }

  function alMover(e: React.PointerEvent) {
    const previo = punteros.current.get(e.pointerId)
    if (!previo) return
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (punteros.current.size === 2 && distInicial.current) {
      const d = distancia()
      if (distInicial.current.d > 0) cambiarZoom((distInicial.current.z * d) / distInicial.current.d)
      return
    }
    const dx = (e.clientX - previo.x) / escala
    const dy = (e.clientY - previo.y) / escala
    setCentro((c) => limitar({ x: c.x - dx, y: c.y - dy }, lado))
  }

  function alSoltar(e: React.PointerEvent) {
    punteros.current.delete(e.pointerId)
    if (punteros.current.size < 2) distInicial.current = null
  }

  const c = limitar(centro, lado)
  const ox = -(c.x - lado / 2) * escala
  const oy = -(c.y - lado / 2) * escala

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        ref={cajaRef}
        className="relative aspect-square w-full max-w-[320px] cursor-grab touch-none overflow-hidden rounded-lg border-4 border-tinta bg-tinta select-none active:cursor-grabbing moderna:rounded-3xl moderna:border moderna:border-white/70 moderna:bg-black moderna:shadow-[0_12px_30px_-12px_rgb(15_23_42/0.5)]"
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onWheel={(e) => cambiarZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}
      >
        <img
          src={img.src}
          alt="Foto a recortar"
          draggable={false}
          className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left"
          style={{ width: w * escala, height: h * escala, transform: `translate(${ox}px, ${oy}px)` }}
        />
        {/* Guías de tercios */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="border border-white/25" />
          ))}
        </div>
      </div>
      <label className="flex w-full max-w-[320px] items-center gap-3 text-sm font-semibold">
        <span aria-hidden>🔍</span>
        <input
          type="range"
          min={1}
          max={ZOOM_MAX}
          step={0.01}
          value={zoom}
          onChange={(e) => cambiarZoom(Number(e.target.value))}
          className="h-12 flex-1 accent-rojo"
          aria-label="Acercar o alejar"
        />
      </label>
      <p className="text-center text-sm text-tinta/70">Arrastra la foto para acomodarla</p>
    </div>
  )
}
