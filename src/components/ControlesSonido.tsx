import type { Cantor } from '../hooks/useCantor'

/** Botón "Activar sonido", selector de voz, probar voz y silencio (pantalla del anfitrión). */
export default function ControlesSonido({ cantor, compacto = false }: { cantor: Cantor; compacto?: boolean }) {
  const { voces, voz, setVozId, silencio, setSilencio, desbloqueado, desbloquear, probar } = cantor

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compacto ? '' : 'rounded-2xl bg-papel p-3 moderna:glass-suave'}`}>
      {!desbloqueado ? (
        <button
          onClick={desbloquear}
          className="anim-carta min-h-14 rounded-2xl border-4 border-tinta bg-mostaza px-5 text-xl font-extrabold shadow moderna:glass-boton moderna:outline-2 moderna:outline-mostaza/70"
        >
          🔊 Activar sonido
        </button>
      ) : (
        !compacto && <span className="px-2 text-lg font-bold text-verde">✅ Sonido activado</span>
      )}

      {voces.length > 0 ? (
        <select
          value={voz?.voiceURI ?? ''}
          onChange={(e) => setVozId(e.target.value)}
          disabled={silencio}
          className="min-h-12 max-w-[16rem] rounded-xl border-2 border-tinta bg-white px-2 text-base disabled:opacity-50 moderna:campo"
          aria-label="Voz del cantor"
        >
          {voces.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name.replace(/^(Microsoft|Google)\s+/, '')} ({v.lang})
            </option>
          ))}
        </select>
      ) : (
        <span className="text-sm text-tinta/60">Este navegador no tiene voces en español.</span>
      )}

      {!compacto && (
        <button
          onClick={probar}
          disabled={silencio}
          className="min-h-12 rounded-xl border-2 border-tinta bg-white px-3 font-bold disabled:opacity-50 moderna:glass-boton"
        >
          🗣️ Probar voz
        </button>
      )}

      <label className="flex min-h-12 cursor-pointer items-center gap-2 px-2 font-semibold">
        <input
          type="checkbox"
          checked={silencio}
          onChange={(e) => setSilencio(e.target.checked)}
          className="h-5 w-5 accent-rojo"
        />
        🔇 Silencio
      </label>
    </div>
  )
}
