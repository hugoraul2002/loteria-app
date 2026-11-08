import { useEffect, useRef } from 'react'

const COLORES = ['#c8102e', '#e0a526', '#1f8a4c', '#e4007c', '#233d91', '#ffffff']

type Pieza = { x: number; y: number; vx: number; vy: number; giro: number; vg: number; w: number; h: number; color: string }

/** Lluvia de confeti en canvas (sin librerías). Dura `segundos` y luego se detiene. */
export default function Confeti({ segundos = 6 }: { segundos?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const ajustar = () => {
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
    }
    ajustar()
    window.addEventListener('resize', ajustar)

    const W = () => canvas.width
    const H = () => canvas.height
    const cantidad = Math.min(220, Math.round(window.innerWidth / 5))
    const nueva = (arriba: boolean): Pieza => ({
      x: Math.random() * W(),
      y: arriba ? -20 * dpr - Math.random() * H() * 0.5 : Math.random() * -H(),
      vx: (Math.random() - 0.5) * 2 * dpr,
      vy: (2 + Math.random() * 3) * dpr,
      giro: Math.random() * Math.PI,
      vg: (Math.random() - 0.5) * 0.3,
      w: (6 + Math.random() * 6) * dpr,
      h: (10 + Math.random() * 8) * dpr,
      color: COLORES[Math.floor(Math.random() * COLORES.length)]!,
    })
    const piezas = Array.from({ length: cantidad }, () => nueva(false))
    const fin = performance.now() + segundos * 1000
    let raf = 0

    const cuadro = (t: number) => {
      ctx.clearRect(0, 0, W(), H())
      const seguir = t < fin
      let vivas = 0
      for (let i = 0; i < piezas.length; i++) {
        const p = piezas[i]!
        p.x += p.vx + Math.sin(t / 400 + i) * 0.6 * dpr
        p.y += p.vy
        p.giro += p.vg
        if (p.y > H() + 20 * dpr) {
          if (seguir) piezas[i] = nueva(true)
          continue
        }
        vivas++
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.giro)
        ctx.scale(1, Math.cos(t / 200 + i)) // efecto de papelito que gira
        ctx.fillStyle = p.color
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        ctx.restore()
      }
      if (seguir || vivas > 0) raf = requestAnimationFrame(cuadro)
    }
    raf = requestAnimationFrame(cuadro)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', ajustar)
    }
  }, [segundos])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 h-full w-full" />
}
