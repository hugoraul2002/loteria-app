import { BUCKET, supabase } from './supabase'

export const LADO_FOTO = 400
const MAX_BYTES = 150 * 1024

/** Cuadrado a recortar, en píxeles de la imagen original. */
export type Recorte = { x: number; y: number; lado: number }

export function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () =>
      reject(new Error('No se pudo abrir la imagen. Prueba con otra foto (JPG o PNG).'))
    img.src = src
  })
}

function aBlob(canvas: HTMLCanvasElement, tipo: string, calidad: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, tipo, calidad))
}

/**
 * Recorta el cuadrado indicado, lo escala a 400×400 y lo comprime a WebP (< 150 KB).
 * Algunos Safari no saben generar WebP desde canvas: en ese caso usa JPEG.
 */
export async function recortarYComprimir(
  img: HTMLImageElement,
  r: Recorte,
): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const canvas = document.createElement('canvas')
  canvas.width = LADO_FOTO
  canvas.height = LADO_FOTO
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Tu navegador no puede procesar imágenes.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, LADO_FOTO, LADO_FOTO)
  ctx.drawImage(img, r.x, r.y, r.lado, r.lado, 0, 0, LADO_FOTO, LADO_FOTO)
  return comprimirCanvas(canvas)
}

/** Comprime un canvas a WebP (< 150 KB), o JPEG si el navegador no sabe hacer WebP. */
export async function comprimirCanvas(
  canvas: HTMLCanvasElement,
): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const prueba = await aBlob(canvas, 'image/webp', 0.85)
  const esWebp = prueba?.type === 'image/webp'
  const tipo = esWebp ? 'image/webp' : 'image/jpeg'

  let blob = esWebp ? prueba : await aBlob(canvas, tipo, 0.85)
  for (let calidad = 0.75; blob && blob.size > MAX_BYTES && calidad >= 0.35; calidad -= 0.1) {
    blob = await aBlob(canvas, tipo, calidad)
  }
  if (!blob) throw new Error('No se pudo comprimir la foto.')
  return { blob, ext: esWebp ? 'webp' : 'jpg' }
}

/** Sube la foto de un personaje. Ruta: {user_id}/{baraja_id}/{personaje_id}-{timestamp}.{ext} */
export async function subirFoto(
  userId: string,
  barajaId: number,
  personajeId: number,
  foto: { blob: Blob; ext: string },
): Promise<string> {
  return subirArchivo(userId, barajaId, personajeId, foto)
}

/** Sube una foto o un audio. Ruta: {user_id}/{baraja_id}/{personaje_id}-{timestamp}.{ext} */
export async function subirArchivo(
  userId: string,
  barajaId: number,
  personajeId: number,
  archivo: { blob: Blob; ext: string },
): Promise<string> {
  const path = `${userId}/${barajaId}/${personajeId}-${Date.now()}.${archivo.ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, archivo.blob, {
    contentType: archivo.blob.type.split(';')[0] || 'application/octet-stream',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw error
  return path
}

/** Borra archivos del bucket sin bloquear al usuario si algo falla. */
export async function borrarArchivos(paths: (string | null | undefined)[]): Promise<void> {
  const limpios = paths.filter((p): p is string => !!p)
  if (limpios.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(limpios)
  if (error) console.warn('No se pudieron borrar archivos viejos:', error.message)
}

/** Borra todos los archivos de la carpeta de una baraja. */
export async function borrarCarpetaBaraja(userId: string, barajaId: number): Promise<void> {
  const carpeta = `${userId}/${barajaId}`
  const { data, error } = await supabase.storage.from(BUCKET).list(carpeta, { limit: 1000 })
  if (error || !data) return
  await borrarArchivos(data.map((f) => `${carpeta}/${f.name}`))
}

/** Precarga imágenes y reporta el avance (0..1). Nunca falla: una foto rota no detiene el juego. */
export async function precargarImagenes(
  urls: string[],
  alAvanzar?: (avance: number) => void,
): Promise<void> {
  if (urls.length === 0) {
    alAvanzar?.(1)
    return
  }
  let listas = 0
  await Promise.all(
    urls.map(async (u) => {
      try {
        const img = await cargarImagen(u)
        await img.decode().catch(() => undefined)
      } catch {
        /* se mostrará el placeholder */
      }
      listas++
      alAvanzar?.(listas / urls.length)
    }),
  )
}
