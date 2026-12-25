import { useEffect, useRef, useState } from 'react'
import type { Personaje } from '../lib/database.types'
import { importarFotos, type ResultadoImportar } from '../lib/importar'

type Props = {
  userId: string
  barajaId: number
  personajes: Personaje[]
  onCreada: (p: Personaje) => void
}

/** Botón para crear muchas cartas de una vez, una por foto. */
export default function ImportarFotos({ userId, barajaId, personajes, onCreada }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null)
  const [resultado, setResultado] = useState<ResultadoImportar | null>(null)

  // Avisar si se intenta cerrar la página a media importación
  const ocupado = avance !== null
  useEffect(() => {
    if (!ocupado) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [ocupado])

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = [...(e.target.files ?? [])]
    e.target.value = ''
    if (archivos.length === 0) return
    setResultado(null)
    setAvance({ hechas: 0, total: archivos.length })
    try {
      setResultado(
        await importarFotos(userId, barajaId, personajes, archivos, onCreada, (hechas, total) =>
          setAvance({ hechas, total }),
        ),
      )
    } finally {
      setAvance(null)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={ocupado}
        className="flex min-h-12 items-center justify-center gap-2 self-start rounded-xl border-4 border-tinta bg-white px-4 font-bold shadow disabled:opacity-60 moderna:glass-boton moderna:rounded-2xl"
      >
        {avance ? `Importando… ${avance.hechas}/${avance.total}` : '📥 Importar varias fotos'}
      </button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={alElegir} />
      <p className="text-sm text-tinta/70">
        {ocupado
          ? 'No cierres esta página hasta que termine.'
          : 'Cada foto será una carta. El nombre sale del archivo, por ejemplo “07 - La tía Rosa.jpg”.'}
      </p>
      {resultado && (
        <div role="status" className="rounded-xl bg-verde/10 px-4 py-3 font-semibold">
          <p>
            ✅ {resultado.creadas} {resultado.creadas === 1 ? 'carta creada' : 'cartas creadas'}
          </p>
          {resultado.repetidas.length > 0 && <p>Ya existían, no se repitieron: {resultado.repetidas.join(', ')}</p>}
          {resultado.fallidas.length > 0 && (
            <div className="text-rojo">
              <p>No se pudieron importar {resultado.fallidas.length}. Vuelve a elegir las mismas fotos para reintentar:</p>
              <ul className="list-disc pl-5">
                {resultado.fallidas.map((f) => (
                  <li key={f.archivo}>
                    {f.archivo}: {f.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
