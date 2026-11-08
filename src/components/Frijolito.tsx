/** Frijolito café con brillo, que "cae" sobre la casilla marcada. */
export default function Frijolito() {
  return (
    <span
      aria-hidden="true"
      className="anim-frijol pointer-events-none absolute top-1/2 left-1/2 block aspect-[1.35/1] w-[52%] rounded-[50%]"
      style={{
        transform: 'translate(-50%, -50%) rotate(-12deg)',
        background:
          'radial-gradient(ellipse at 32% 28%, #c58b5a 0%, #8a5230 30%, #5a3014 70%, #3b1d0a 100%)',
        boxShadow: '0 4px 6px rgba(0,0,0,.45), inset -3px -4px 6px rgba(0,0,0,.35)',
      }}
    >
      {/* Brillo y la "rayita" del frijol */}
      <span className="absolute top-[18%] left-[22%] h-[22%] w-[30%] rounded-[50%] bg-white/45 blur-[1px]" />
      <span className="absolute top-[46%] left-[40%] h-[10%] w-[34%] rounded-full bg-[#f4e1c8]/70" />
    </span>
  )
}
