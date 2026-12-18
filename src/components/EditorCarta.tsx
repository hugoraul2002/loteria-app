import { useCallback, useEffect, useRef, useState } from 'react'
import type { Personaje } from '../lib/database.types'
import { supabase, urlPublica } from '../lib/supabase'
import { mensajeError } from '../lib/errores'
import {
  borrarArchivos,
  cargarImagen,
  recortarYComprimir,
  subirArchivo,
  subirFoto,
  type Recorte,
} from '../lib/imagenes'
import Carta from './Carta'
import Recortador from './Recortador'
import GrabadorAudio, { type AudioGrabado } from './GrabadorAudio'

export const MAX_VERSO = 200

type Props = {
  userId: string
  barajaId: number
  /** null = carta nueva */
  personaje: Personaje | null
  numeroSugerido: number
  onCerrar: () => void
  onGuardado: (p: Personaje) => void
  onBorrado: (id: number) => void
}

export default function EditorCarta({
  userId,
  barajaId,
  personaje,
  numeroSugerido,
  onCerrar,
  onGuardado,
  onBorrado,
}: Props) {
  // Una vez creada (aunque falle la foto), la carta ya existe: los reintentos la actualizan.
  const [actual, setActual] = useState<Personaje | null>(personaje)
  const esNueva = actual === null
  const [nombre, setNombre] = useState(personaje?.nombre ?? '')
  const [numero, setNumero] = useState(String(personaje?.numero ?? numeroSugerido))
  const [verso, setVerso] = useState(personaje?.verso ?? '')
  const [fotoNueva, setFotoNueva] = useState<HTMLImageElement | null>(null)
  const [quitarFoto, setQuitarFoto] = useState(false)
  const [audioNuevo, setAudioNuevo] = useState<AudioGrabado | null>(null)
  const [quitarAudio, setQuitarAudio] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)

  const recorte = useRef<Recorte | null>(null)
  const urlObjeto = useRef<string | null>(null)
  const inputGaleria = useRef<HTMLInputElement>(null)
  const inputCamara = useRef<HTMLInputElement>(null)
  const inputNombre = useRef<HTMLInputElement>(null)

  const alRecortar = useCallback((r: Recorte) => {
    recorte.current = r
  }, [])

  useEffect(() => {
    if (esNueva) inputNombre.current?.focus()
    const alTecla = (e: KeyboardEvent) => e.key === 'Escape' && !guardando && onCerrar()
    window.addEventListener('keydown', alTecla)
    return () => window.removeEventListener('keydown', alTecla)
  }, [esNueva, guardando, onCerrar])

  // Liberar la URL temporal de la foto al salir
  useEffect(() => () => void (urlObjeto.current && URL.revokeObjectURL(urlObjeto.current)), [])

  async function alElegirArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    if (!archivo.type.startsWith('image/')) {
      setError('Ese archivo no es una imagen.')
      return
    }
    setError(null)
    try {
      if (urlObjeto.current) URL.revokeObjectURL(urlObjeto.current)
      urlObjeto.current = URL.createObjectURL(archivo)
      const img = await cargarImagen(urlObjeto.current)
      setFotoNueva(img)
      setQuitarFoto(false)
    } catch (err) {
      setError(mensajeError(err))
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const nombreLimpio = nombre.trim()
    const num = Number(numero)
    if (!nombreLimpio) return setError('Escribe el nombre de la carta.')
    if (!Number.isInteger(num) || num < 1) return setError('El número debe ser 1 o mayor.')

    setGuardando(true)
    setError(null)
    const versoLimpio = verso.trim() || null
    const fotoAnterior = actual?.imagen_path ?? null
    const audioAnterior = actual?.audio_path ?? null

    try {
      // 1. Crear o actualizar los datos de texto
      let fila: Personaje
      if (esNueva) {
        const { data, error: err } = await supabase
          .from('personajes')
          .insert({ baraja_id: barajaId, numero: num, nombre: nombreLimpio, verso: versoLimpio })
          .select()
          .single()
        if (err) throw err
        fila = data
        setActual(data)
        onGuardado(data)
      } else {
        fila = actual
      }

      // 2. Subir la foto nueva (necesita el id del personaje para la ruta)
      let imagenPath = fila.imagen_path
      if (fotoNueva && recorte.current) {
        try {
          const foto = await recortarYComprimir(fotoNueva, recorte.current)
          imagenPath = await subirFoto(userId, barajaId, fila.id, foto)
        } catch (errFoto) {
          throw new Error(
            `La foto no se pudo subir (${mensajeError(errFoto)}).${esNueva ? ' La carta sí se creó.' : ''} Intenta de nuevo.`,
          )
        }
      } else if (quitarFoto) {
        imagenPath = null
      }

      // 2b. Subir el audio grabado
      let audioPath = fila.audio_path
      if (audioNuevo) {
        try {
          audioPath = await subirArchivo(userId, barajaId, fila.id, audioNuevo)
        } catch (errAudio) {
          if (imagenPath && imagenPath !== fila.imagen_path) await borrarArchivos([imagenPath])
          throw new Error(
            `El audio no se pudo subir (${mensajeError(errAudio)}).${esNueva ? ' La carta sí se creó.' : ''} Intenta de nuevo.`,
          )
        }
      } else if (quitarAudio) {
        audioPath = null
      }

      // 3. Guardar cambios
      const cambios = {
        numero: num,
        nombre: nombreLimpio,
        verso: versoLimpio,
        imagen_path: imagenPath,
        audio_path: audioPath,
      }
      const yaEstaba =
        fila.numero === num &&
        fila.nombre === nombreLimpio &&
        fila.verso === versoLimpio &&
        fila.imagen_path === imagenPath &&
        fila.audio_path === audioPath
      if (!yaEstaba) {
        const { data, error: err } = await supabase
          .from('personajes')
          .update(cambios)
          .eq('id', fila.id)
          .select()
          .single()
        if (err) {
          // No dejar archivos huérfanos
          await borrarArchivos([
            imagenPath !== fotoAnterior ? imagenPath : null,
            audioPath !== audioAnterior ? audioPath : null,
          ])
          throw err
        }
        fila = data
      }

      // 4. Borrar la foto vieja si se reemplazó o se quitó
      await borrarArchivos([
        fotoAnterior !== fila.imagen_path ? fotoAnterior : null,
        audioAnterior !== fila.audio_path ? audioAnterior : null,
      ])
      if (audioNuevo) URL.revokeObjectURL(audioNuevo.url)

      onGuardado(fila)
      onCerrar()
    } catch (err) {
      setError(err instanceof Error && !('code' in err) && !('status' in err) ? err.message : mensajeError(err))
      setGuardando(false)
    }
  }

  async function borrar() {
    if (!actual) return
    setGuardando(true)
    setError(null)
    const { error: err } = await supabase.from('personajes').delete().eq('id', actual.id)
    if (err) {
      setError(
        err.code === '23503'
          ? 'No se puede borrar: esta carta ya salió en una sala.'
          : mensajeError(err),
      )
      setGuardando(false)
      setConfirmarBorrar(false)
      return
    }
    await borrarArchivos([actual.imagen_path, actual.audio_path])
    onBorrado(actual.id)
    onCerrar()
  }

  const urlActual = quitarFoto ? null : urlPublica(actual?.imagen_path)
  const numeroVista = Number(numero) > 0 ? Number(numero) : numeroSugerido

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4 moderna:bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-editor"
      onClick={(e) => e.target === e.currentTarget && !guardando && onCerrar()}
    >
      <form
        onSubmit={guardar}
        className="flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-papel shadow-2xl sm:max-h-[95dvh] sm:rounded-3xl moderna:glass-fuerte moderna:anim-entrada moderna:rounded-t-[2rem] sm:moderna:rounded-[2rem]"
      >
        <header className="flex items-center justify-between gap-2 border-b-4 border-rojo px-5 py-3 moderna:border-b moderna:linea-vidrio">
          <h2 id="titulo-editor" className="font-cartel text-2xl text-rojo moderna:text-tinta">
            {esNueva ? 'Nueva carta' : 'Editar carta'}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="flex h-12 w-12 items-center justify-center rounded-full text-3xl hover:bg-black/10 moderna:glass-boton moderna:text-2xl"
            aria-label="Cerrar"
          >
            ×
          </button>
        </header>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 sm:grid-cols-2">
          {/* Foto */}
          <section className="flex flex-col items-center gap-3">
            {fotoNueva ? (
              <Recortador img={fotoNueva} onCambio={alRecortar} />
            ) : (
              <Carta
                numero={numeroVista}
                nombre={nombre.trim() || 'Nombre'}
                imagenUrl={urlActual}
                className="w-44 sm:w-56"
              />
            )}
            <div className="flex w-full max-w-[320px] flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => inputGaleria.current?.click()}
                className="min-h-12 flex-1 rounded-xl border-2 border-tinta bg-white px-3 font-bold moderna:glass-boton"
              >
                🖼️ Elegir foto
              </button>
              <button
                type="button"
                onClick={() => inputCamara.current?.click()}
                className="min-h-12 flex-1 rounded-xl border-2 border-tinta bg-white px-3 font-bold moderna:glass-boton"
              >
                📷 Tomar foto
              </button>
              {fotoNueva && (
                <button
                  type="button"
                  onClick={() => setFotoNueva(null)}
                  className="min-h-12 w-full rounded-xl px-3 font-semibold text-tinta/70 underline"
                >
                  Cancelar foto nueva
                </button>
              )}
              {!fotoNueva && urlActual && (
                <button
                  type="button"
                  onClick={() => setQuitarFoto(true)}
                  className="min-h-12 w-full rounded-xl px-3 font-semibold text-rojo underline"
                >
                  Quitar foto
                </button>
              )}
            </div>
            <input ref={inputGaleria} type="file" accept="image/*" hidden onChange={alElegirArchivo} />
            <input
              ref={inputCamara}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={alElegirArchivo}
            />
          </section>

          {/* Datos */}
          <section className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-bold">Nombre</span>
              <input
                ref={inputNombre}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                maxLength={40}
                placeholder="La tía Rosa"
                className="min-h-12 rounded-xl border-2 border-tinta bg-white px-3 text-lg moderna:campo"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Número</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                className="min-h-12 w-32 rounded-xl border-2 border-tinta bg-white px-3 text-lg moderna:campo"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Verso (lo que canta el cantor)</span>
              <textarea
                value={verso}
                onChange={(e) => setVerso(e.target.value)}
                maxLength={MAX_VERSO}
                rows={4}
                placeholder="La que siempre llega tarde pero con tamales."
                className="rounded-xl border-2 border-tinta bg-white px-3 py-2 text-lg moderna:campo"
              />
              <span className="self-end text-xs text-tinta/60">
                {verso.length}/{MAX_VERSO}
              </span>
            </label>
            <GrabadorAudio
              audioActual={urlPublica(actual?.audio_path)}
              nuevo={audioNuevo}
              onGrabado={setAudioNuevo}
              quitar={quitarAudio}
              onQuitar={setQuitarAudio}
              disabled={guardando}
            />
          </section>
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-2 rounded-xl bg-rojo/10 px-4 py-3 font-semibold text-rojo">
            {error}
          </p>
        )}

        <footer className="flex flex-wrap items-center gap-3 border-t-2 border-tinta/10 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] moderna:border-t moderna:linea-vidrio">
          {!esNueva &&
            (confirmarBorrar ? (
              <div className="flex items-center gap-2">
                <span className="font-semibold">¿Seguro?</span>
                <button
                  type="button"
                  onClick={borrar}
                  disabled={guardando}
                  className="min-h-12 rounded-xl bg-rojo px-4 font-bold text-white moderna:boton-vivo"
                >
                  Sí, borrar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmarBorrar(false)}
                  className="min-h-12 rounded-xl px-3 font-semibold underline"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmarBorrar(true)}
                disabled={guardando}
                className="min-h-12 rounded-xl px-3 font-semibold text-rojo underline"
              >
                🗑️ Borrar carta
              </button>
            ))}
          <button
            type="submit"
            disabled={guardando}
            className="ml-auto min-h-12 rounded-xl bg-verde px-6 text-lg font-extrabold text-white shadow disabled:opacity-60 moderna:boton-vivo"
          >
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </footer>
      </form>
    </div>
  )
}
