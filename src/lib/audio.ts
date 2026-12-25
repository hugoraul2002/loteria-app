// El cantor: SOLO se usa en la pantalla del anfitrión. Los teléfonos nunca reproducen audio.
//
// Prioridad al cantar una carta:
//   1. Audio grabado (audio_path)
//   2. Voz sintética (speechSynthesis) leyendo "{numero}. {nombre}. {verso}"
//
// iOS y Chrome bloquean el audio hasta que el usuario toca la pantalla. Por eso usamos UN SOLO
// elemento <audio> que se "desbloquea" con un toque (desbloquearAudio) y luego solo le cambiamos
// la fuente. Los audios se precargan como blobs para que suenen al instante.

import { urlPublica } from './supabase'

export type CartaParaCantar = {
  id: number
  numero: number
  nombre: string
  verso: string | null
  audio_path: string | null
}

const hayVoz = typeof window !== 'undefined' && 'speechSynthesis' in window

// ---------- Reproductor único ----------

let elemento: HTMLAudioElement | null = null
function reproductor(): HTMLAudioElement {
  elemento ??= new Audio()
  elemento.preload = 'auto'
  return elemento
}

/** WAV silencioso de 0.1 s generado en el navegador (para desbloquear el audio). */
let urlSilencio: string | null = null
function silencio(): string {
  if (urlSilencio) return urlSilencio
  const muestras = 800 // 0.1 s a 8 kHz, 8 bits, mono
  const b = new DataView(new ArrayBuffer(44 + muestras))
  const txt = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)))
  txt(0, 'RIFF')
  b.setUint32(4, 36 + muestras, true)
  txt(8, 'WAVEfmt ')
  b.setUint32(16, 16, true)
  b.setUint16(20, 1, true) // PCM
  b.setUint16(22, 1, true) // mono
  b.setUint32(24, 8000, true)
  b.setUint32(28, 8000, true)
  b.setUint16(32, 1, true)
  b.setUint16(34, 8, true)
  txt(36, 'data')
  b.setUint32(40, muestras, true)
  for (let i = 0; i < muestras; i++) b.setUint8(44 + i, 128)
  urlSilencio = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))
  return urlSilencio
}

// ---------- Desbloqueo (estado observable) ----------

let desbloqueado = false
const oyentes = new Set<() => void>()
export const audioDesbloqueado = () => desbloqueado
export function alCambiarDesbloqueo(fn: () => void): () => void {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

/**
 * Debe llamarse DENTRO de un toque/clic/tecla del usuario (sin `await` antes):
 * reproduce un sonido silencioso y una frase vacía para que el navegador permita el audio.
 */
export function desbloquearAudio(): void {
  const el = reproductor()
  el.src = silencio()
  const intento = el.play()
  if (hayVoz) {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  }
  void intento
    .then(() => {
      desbloqueado = true
      oyentes.forEach((f) => f())
    })
    .catch(() => {
      /* sigue bloqueado: se mostrará el botón otra vez */
    })
}

// ---------- Voces ----------

const ORDEN_IDIOMA = ['es-mx', 'es-us', 'es-419', 'es-es']

/** Voces en español disponibles, primero las de México. Puede venir vacío al inicio (cargan después). */
export function vocesEnEspanol(): SpeechSynthesisVoice[] {
  if (!hayVoz) return []
  const rango = (v: SpeechSynthesisVoice) => {
    const i = ORDEN_IDIOMA.indexOf(v.lang.toLowerCase().replace('_', '-'))
    return i === -1 ? ORDEN_IDIOMA.length : i
  }
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('es'))
    .sort((a, b) => rango(a) - rango(b) || Number(b.localService) - Number(a.localService) || a.name.localeCompare(b.name))
}

export function alCambiarVoces(fn: () => void): () => void {
  if (!hayVoz) return () => undefined
  window.speechSynthesis.addEventListener('voiceschanged', fn)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', fn)
}

export const VELOCIDAD_VOZ = 0.9

/** Lee un texto con la voz sintética elegida. */
export function hablar(texto: string, voz: SpeechSynthesisVoice | null): void {
  if (!hayVoz) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(texto)
  u.lang = voz?.lang ?? 'es-MX'
  if (voz) u.voice = voz
  u.rate = VELOCIDAD_VOZ
  // Chrome a veces ignora un speak() pegado a un cancel(): un respiro lo evita.
  setTimeout(() => {
    synth.resume()
    synth.speak(u)
  }, 60)
}

// ---------- Precarga de audios grabados ----------

const precargados = new Map<string, string>() // audio_path → blob URL

/** Descarga todos los audios grabados de la baraja (al abrir la sala). Nunca falla. */
export async function precargarAudios(paths: (string | null)[]): Promise<void> {
  const pendientes = paths.filter((p): p is string => !!p && !precargados.has(p))
  await Promise.all(
    pendientes.map(async (p) => {
      try {
        const r = await fetch(urlPublica(p)!)
        if (!r.ok) return
        precargados.set(p, URL.createObjectURL(await r.blob()))
      } catch {
        /* si falla, se intentará directo desde la URL al cantar */
      }
    }),
  )
}

// ---------- Cantar ----------

export function textoDeCarta(c: Pick<CartaParaCantar, 'numero' | 'nombre' | 'verso'>): string {
  return [`${c.numero}`, c.nombre, c.verso?.trim()].filter(Boolean).join('. ')
}

/** Detiene lo que esté sonando (audio o voz). */
export function detener(): void {
  if (elemento) {
    elemento.onerror = null
    elemento.pause()
  }
  if (hayVoz) window.speechSynthesis.cancel()
}

let turnoActual = 0

/** Canta una carta: su audio grabado si tiene; si no (o si falla), la voz sintética. */
export function cantar(c: CartaParaCantar, voz: SpeechSynthesisVoice | null): void {
  detener()
  const turno = ++turnoActual
  // Un audio que falla avisa dos veces (onerror y play()): la voz debe leer la carta una sola vez,
  // y nunca si mientras tanto ya salió otra carta.
  let yaHablo = false
  const porVoz = () => {
    if (yaHablo || turno !== turnoActual) return
    yaHablo = true
    hablar(textoDeCarta(c), voz)
  }
  const url = c.audio_path ? (precargados.get(c.audio_path) ?? urlPublica(c.audio_path)) : null
  if (!url) return porVoz()

  const el = reproductor()
  el.onerror = porVoz
  el.src = url
  el.currentTime = 0
  el.play().catch((e: unknown) => {
    // NotAllowedError = audio bloqueado: la voz tampoco sonará, pero lo intentamos.
    if (e instanceof DOMException && e.name === 'AbortError') return // otra carta lo interrumpió
    porVoz()
  })
}
