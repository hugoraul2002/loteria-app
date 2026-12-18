const COLORES = ['#c8102e', '#e0a526', '#1f8a4c', '#e4007c', '#233d91', '#6b3e1f', '#0e8a8a', '#d9531e']

export function colorDeNumero(numero: number): string {
  return COLORES[Math.abs(numero) % COLORES.length]!
}

export function iniciales(nombre: string): string {
  const palabras = nombre
    .trim()
    .split(/\s+/)
    .filter((p) => !/^(el|la|los|las|de|del|y)$/i.test(p))
  const base = palabras.length ? palabras : nombre.trim().split(/\s+/)
  return (
    base
      .slice(0, 2)
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  )
}

type Props = {
  numero: number
  nombre: string
  imagenUrl: string | null
  className?: string
  /** Lo que se muestra encima de la foto (p. ej. un frijolito). */
  children?: React.ReactNode
}

/**
 * Carta estilo lotería mexicana: marco, número arriba a la izquierda, foto y nombre en tipografía de cartel.
 * En la piel moderna: tarjeta de vidrio redondeada, foto con esquinas suaves y el número en una pastilla.
 * Se escala sola con el ancho de su contenedor (unidades cqw).
 */
export default function Carta({ numero, nombre, imagenUrl, className = '', children }: Props) {
  return (
    <div className={`@container ${className}`}>
      <div
        className="relative flex aspect-[3/4] flex-col overflow-hidden rounded-[4cqw] border-[2.5cqw] border-tinta bg-white shadow-[0_2px_6px_rgba(0,0,0,.25)] moderna:carta-vidrio moderna:rounded-[9cqw]"
        style={{ padding: '3cqw' }}
      >
        <div className="relative flex-1 overflow-hidden rounded-[2cqw] border-[1cqw] border-tinta moderna:rounded-[6.5cqw] moderna:border-0">
          {imagenUrl ? (
            <img
              src={imagenUrl}
              alt={nombre}
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center font-carta text-white"
              style={{ backgroundColor: colorDeNumero(numero), fontSize: '30cqw' }}
              aria-label={nombre}
            >
              {iniciales(nombre)}
            </div>
          )}
          <span
            className="absolute top-0 left-0 rounded-br-[3cqw] bg-white/90 font-carta leading-none text-tinta moderna:tabular-nums moderna:top-[4cqw] moderna:left-[4cqw] moderna:rounded-full moderna:bg-black/55 moderna:text-white moderna:shadow-[0_2px_6px_rgb(0_0_0/0.25)] moderna:p-[1.8cqw_3.8cqw]! moderna:text-[10.5cqw]!"
            style={{ fontSize: '13cqw', padding: '1.5cqw 3cqw 2cqw 2cqw' }}
          >
            {numero}
          </span>
          {children}
        </div>
        <p
          className="line-clamp-2 text-center font-carta leading-[1.05] break-words text-tinta moderna:leading-[1.1]"
          style={{ fontSize: nombre.length > 14 ? '8cqw' : '10cqw', paddingTop: '2.5cqw' }}
          title={nombre}
        >
          {nombre}
        </p>
      </div>
    </div>
  )
}
