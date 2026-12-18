const COLORES = ['#c8102e', '#e0a526', '#1f8a4c', '#e4007c', '#233d91']

/**
 * Tira decorativa de papel picado para los encabezados.
 * En la piel moderna se cambia por un espacio del mismo alto con una línea fina de color.
 */
export default function PapelPicado({ className = '' }: { className?: string }) {
  return (
    <>
      <TiraPapel className={`moderna:hidden ${className}`} />
      <div aria-hidden="true" className={`hidden h-10 moderna:block ${className}`}>
        <div className="mx-auto h-[3px] w-full bg-linear-to-r from-rosa/0 via-anil/45 to-rosa/0 dark:via-anil/70" />
      </div>
    </>
  )
}

function TiraPapel({ className }: { className: string }) {
  const banderas = 14
  const ancho = 40
  return (
    <svg
      className={`block h-10 w-full ${className}`}
      viewBox={`0 0 ${banderas * ancho} 44`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line x1="0" y1="2" x2={banderas * ancho} y2="2" stroke="#2a1a12" strokeWidth="2" />
      {Array.from({ length: banderas }, (_, i) => {
        const x = i * ancho + 2
        const w = ancho - 4
        const color = COLORES[i % COLORES.length]
        const picos = Array.from({ length: 4 }, (_, k) => {
          const px = x + (w / 4) * k
          return `${px + w / 8},44 ${px + w / 4},38`
        }).join(' ')
        return (
          <g key={i}>
            <polygon points={`${x},2 ${x + w},2 ${x + w},38 ${picos} ${x},38`} fill={color} />
            <circle cx={x + w / 2} cy="17" r="5" fill="#fbf3e0" />
            <rect x={x + 6} y="9" width="4" height="4" fill="#fbf3e0" transform={`rotate(45 ${x + 8} 11)`} />
            <rect x={x + w - 10} y="9" width="4" height="4" fill="#fbf3e0" transform={`rotate(45 ${x + w - 8} 11)`} />
            <rect x={x + w / 2 - 2} y="27" width="4" height="4" fill="#fbf3e0" transform={`rotate(45 ${x + w / 2} 29)`} />
          </g>
        )
      })}
    </svg>
  )
}
