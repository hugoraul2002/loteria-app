import { useEffect, useRef, useState } from 'react'

export const MAX_SEGUNDOS = 15

export type AudioGrabado = { blob: Blob; ext: string; url: string }

/** Formato que soporta el navegador, en orden de preferencia, con su extensión. */
function elegirFormato(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const opciones = [
    { mime: 'audio/webm;codecs=opus', ext: 'webm' },
    { mime: 'audio/mp4', ext: 'm4a' },
    { mime: 'audio/webm', ext: 'webm' },
    { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ]
  return opciones.find((o) => MediaRecorder.isTypeSupported(o.mime)) ?? { mime: '', ext: '' }
}

function extDeMime(mime: string): string {
  if (mime.includes('mp4') || mime.includes('aac')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mpeg')) return 'mp3'
  return 'webm'
}

type Props = {
  /** URL del audio que ya tiene la carta (o null) */
  audioActual: string | null
  /** Audio recién grabado, aún sin guardar */
  nuevo: AudioGrabado | null
  onGrabado: (a: AudioGrabado | null) => void
  quitar: boolean
  onQuitar: (v: boolean) => void
  disabled?: boolean
}

/**
 * Grabar el verso con el micrófono (máx. 15 s): grabar, escuchar, volver a grabar, borrar.
 * El audio se guarda junto con la carta al apretar "Guardar".
 */
export default function GrabadorAudio({ audioActual, nuevo, onGrabado, quitar, onQuitar, disabled }: Props) {
  const [grabando, setGrabando] = useState(false)
  const [segundos, setSegundos] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const grabador = useRef<MediaRecorder | null>(null)
  const flujo = useRef<MediaStream | null>(null)
  const tope = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null)

  const sePuede = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && elegirFormato() !== null

  function soltarMicrofono() {
    flujo.current?.getTracks().forEach((t) => t.stop())
    flujo.current = null
    if (tope.current) clearTimeout(tope.current)
    if (reloj.current) clearInterval(reloj.current)
  }

  // Al cerrar el editor: dejar de grabar y apagar el micrófono
  useEffect(
    () => () => {
      if (grabador.current?.state === 'recording') grabador.current.stop()
      soltarMicrofono()
    },
    [],
  )

  async function empezar() {
    setError(null)
    const formato = elegirFormato()
    if (!formato) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      flujo.current = stream
      const rec = new MediaRecorder(stream, formato.mime ? { mimeType: formato.mime } : undefined)
      const trozos: Blob[] = []
      rec.ondataavailable = (e) => e.data.size > 0 && trozos.push(e.data)
      rec.onstop = () => {
        soltarMicrofono()
        setGrabando(false)
        const tipo = rec.mimeType || formato.mime || 'audio/webm'
        const blob = new Blob(trozos, { type: tipo })
        if (blob.size === 0) return setError('No se grabó nada. Intenta de nuevo.')
        if (nuevo) URL.revokeObjectURL(nuevo.url)
        onGrabado({ blob, ext: formato.ext || extDeMime(tipo), url: URL.createObjectURL(blob) })
        onQuitar(false)
      }
      grabador.current = rec
      rec.start()
      setGrabando(true)
      setSegundos(0)
      const inicio = Date.now()
      reloj.current = setInterval(() => setSegundos(Math.min(MAX_SEGUNDOS, (Date.now() - inicio) / 1000)), 100)
      tope.current = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_SEGUNDOS * 1000)
    } catch (e) {
      soltarMicrofono()
      const nombre = e instanceof DOMException ? e.name : ''
      setError(
        nombre === 'NotAllowedError'
          ? 'No diste permiso para usar el micrófono. Actívalo en el candado de la barra de direcciones.'
          : nombre === 'NotFoundError'
            ? 'No encontramos un micrófono.'
            : 'No se pudo usar el micrófono.',
      )
    }
  }

  function parar() {
    if (grabador.current?.state === 'recording') grabador.current.stop()
  }

  function borrar() {
    if (nuevo) {
      URL.revokeObjectURL(nuevo.url)
      onGrabado(null)
    }
    if (audioActual) onQuitar(true)
  }

  const urlParaEscuchar = nuevo?.url ?? (quitar ? null : audioActual)

  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-tinta/20 bg-white p-3 moderna:glass-suave moderna:rounded-2xl">
      <p className="font-bold">
        Audio <span className="font-normal text-tinta/60">(opcional, máx. {MAX_SEGUNDOS} s)</span>
      </p>

      {!sePuede ? (
        <p className="text-sm text-tinta/70">
          Este navegador no permite grabar aquí. La grabación necesita una conexión segura (https o
          localhost): desde el teléfono funcionará cuando la app esté publicada. Mientras, se usará la voz
          sintética.
        </p>
      ) : grabando ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={parar}
            className="min-h-12 rounded-xl bg-rojo px-4 font-bold text-white moderna:boton-vivo"
          >
            ⏹ Detener
          </button>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-tinta/10">
            <div className="h-full bg-rojo moderna:rounded-full moderna:bg-linear-to-r moderna:from-rosa moderna:to-rojo" style={{ width: `${(segundos / MAX_SEGUNDOS) * 100}%` }} />
          </div>
          <span className="w-14 text-right font-mono tabular-nums">
            <span className="mr-1 inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-rojo" />
            {segundos.toFixed(0)}s
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {urlParaEscuchar && <audio src={urlParaEscuchar} controls className="h-12 max-w-full flex-1" />}
          <button
            type="button"
            onClick={empezar}
            disabled={disabled}
            className="min-h-12 rounded-xl border-2 border-tinta bg-white px-3 font-bold disabled:opacity-50 moderna:glass-boton"
          >
            {urlParaEscuchar ? '🔁 Volver a grabar' : '⏺ Grabar'}
          </button>
          {urlParaEscuchar && (
            <button
              type="button"
              onClick={borrar}
              disabled={disabled}
              className="min-h-12 rounded-xl px-3 font-semibold text-rojo underline"
            >
              🗑️ Borrar
            </button>
          )}
        </div>
      )}

      {nuevo && !grabando && <p className="text-sm text-verde">Grabación nueva: se guarda al apretar “Guardar”.</p>}
      {quitar && !nuevo && <p className="text-sm text-rojo">El audio se borrará al guardar.</p>}
      {!urlParaEscuchar && !grabando && sePuede && (
        <p className="text-sm text-tinta/60">Sin audio: el cantor leerá el verso con voz sintética.</p>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-rojo">
          {error}
        </p>
      )}
    </div>
  )
}
