/**
 * Frijolito café con brillo, que "cae" sobre la casilla marcada.
 * En la piel moderna es una ficha de vidrio brillante (estilos en index.css, clase .frijol).
 */
export default function Frijolito() {
  return (
    <span
      aria-hidden="true"
      className="frijol anim-frijol pointer-events-none absolute top-1/2 left-1/2 block aspect-[1.35/1] w-[52%] rounded-[50%]"
      style={{ transform: 'translate(-50%, -50%) rotate(-12deg)' }}
    >
      {/* Brillo y la "rayita" del frijol (solo en la piel clásica) */}
      <span className="absolute top-[18%] left-[22%] h-[22%] w-[30%] rounded-[50%] bg-white/45 blur-[1px] moderna:hidden" />
      <span className="absolute top-[46%] left-[40%] h-[10%] w-[34%] rounded-full bg-[#f4e1c8]/70 moderna:hidden" />
    </span>
  )
}
