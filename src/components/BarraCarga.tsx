/** Barra de "Cargando cartas…" para la precarga de imágenes. */
export default function BarraCarga({ avance, texto = 'Cargando cartas…' }: { avance: number; texto?: string }) {
  const pct = Math.round(Math.min(Math.max(avance, 0), 1) * 100)
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-2 p-6" role="status">
      <p className="font-cartel text-2xl text-rojo">{texto}</p>
      <div className="h-5 w-full overflow-hidden rounded-full border-2 border-tinta bg-white">
        <div className="h-full bg-verde transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      <p className="font-semibold">{pct}%</p>
    </div>
  )
}
