// Apariencia de la app: "piel" (clásica o moderna) y modo de color (solo en la moderna).
// Es una PREFERENCIA de este dispositivo (localStorage), nunca estado del juego.
// Se aplica como atributos en <html>: data-skin="clasica|moderna" y data-theme="light|dark".
// index.html tiene un script en línea con la misma lógica para evitar un parpadeo al cargar.

export type Skin = 'clasica' | 'moderna'
export type ModoColor = 'sistema' | 'claro' | 'oscuro'
export type Tema = 'light' | 'dark'

export type Apariencia = {
  skin: Skin
  modo: ModoColor
  /** Tema que realmente se ve (la clásica siempre es clara). */
  tema: Tema
}

const CLAVE_SKIN = 'loteria.skin'
const CLAVE_MODO = 'loteria.modo'

/** Color de la barra de estado del teléfono (meta theme-color) para cada combinación. */
const COLOR_BARRA: Record<Skin, Record<Tema, string>> = {
  clasica: { light: '#c8102e', dark: '#c8102e' },
  moderna: { light: '#eef1f7', dark: '#0a0e1c' },
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}

function escribir(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento: la preferencia dura solo esta visita */
  }
}

const leerSkin = (): Skin => (leer(CLAVE_SKIN) === 'moderna' ? 'moderna' : 'clasica')
function leerModo(): ModoColor {
  const m = leer(CLAVE_MODO)
  return m === 'claro' || m === 'oscuro' ? m : 'sistema'
}

const consulta =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

function calcular(skin: Skin, modo: ModoColor): Apariencia {
  const oscuro = modo === 'oscuro' || (modo === 'sistema' && !!consulta?.matches)
  return { skin, modo, tema: skin === 'moderna' && oscuro ? 'dark' : 'light' }
}

let actual: Apariencia = calcular(leerSkin(), leerModo())
const oyentes = new Set<() => void>()
/** Pantallas que necesitan verse clásicas (la de imprimir tablas). */
let forzadas = 0

function aplicar() {
  if (typeof document === 'undefined') return
  const skin: Skin = forzadas > 0 ? 'clasica' : actual.skin
  const tema: Tema = forzadas > 0 ? 'light' : actual.tema
  const raiz = document.documentElement
  raiz.dataset.skin = skin
  raiz.dataset.theme = tema
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = COLOR_BARRA[skin][tema]
}

function actualizar(siguiente: Apariencia) {
  actual = siguiente
  aplicar()
  oyentes.forEach((o) => o())
}

// Seguir al sistema cuando el modo es "sistema", y sincronizar otras pestañas del mismo navegador.
consulta?.addEventListener?.('change', () => {
  if (actual.modo === 'sistema') actualizar(calcular(actual.skin, actual.modo))
})
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === CLAVE_SKIN || e.key === CLAVE_MODO) actualizar(calcular(leerSkin(), leerModo()))
  })
}
aplicar()

export function suscribirApariencia(oyente: () => void): () => void {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

export const leerApariencia = (): Apariencia => actual

export function cambiarSkin(skin: Skin) {
  escribir(CLAVE_SKIN, skin)
  actualizar(calcular(skin, actual.modo))
}

export function cambiarModo(modo: ModoColor) {
  escribir(CLAVE_MODO, modo)
  actualizar(calcular(actual.skin, modo))
}

/**
 * Mientras esté activa, la página se ve con la piel clásica y clara (para imprimir en papel blanco).
 * Devuelve la función que la desactiva.
 */
export function forzarClasica(): () => void {
  forzadas++
  aplicar()
  return () => {
    forzadas = Math.max(0, forzadas - 1)
    aplicar()
  }
}
