// Importar muchas cartas de una vez: una foto = una carta.
// El número y el nombre salen del archivo: "07 - La Novia de Chuky.jpg" → 7, "La Novia de Chuky".

import { supabase } from './supabase'
import { mensajeError } from './errores'
import { borrarArchivos, cargarImagen, recortarYComprimir, subirFoto } from './imagenes'
import type { Personaje } from './database.types'

const MAX_NOMBRE = 40

/** Lee número (opcional) y nombre del nombre del archivo. El número solo cuenta si va seguido de - _ . o ) */
export function leerNombreArchivo(archivo: string): { numero: number | null; nombre: string } {
  const base = archivo.normalize('NFC').replace(/\.[^.]+$/, '').trim()
  const m = base.match(/^(\d{1,3})\s*[-_.)]\s*(.+)$/)
  const nombre = (m ? m[2]! : base).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE).trim()
  const numero = m ? Number(m[1]) : 0
  return { numero: numero > 0 ? numero : null, nombre: nombre || 'Sin nombre' }
}

const clave = (nombre: string) => nombre.trim().toLowerCase()

export type ResultadoImportar = {
  creadas: number
  /** Ya había una carta con ese nombre: no se duplica (así se puede repetir la importación si algo falla). */
  repetidas: string[]
  fallidas: { archivo: string; motivo: string }[]
}

async function crearCarta(userId: string, barajaId: number, numero: number, nombre: string, archivo: File) {
  const url = URL.createObjectURL(archivo)
  try {
    // Primero la foto: si el archivo no sirve, no se crea nada
    const img = await cargarImagen(url)
    const lado = Math.min(img.naturalWidth, img.naturalHeight)
    const foto = await recortarYComprimir(img, {
      x: (img.naturalWidth - lado) / 2,
      y: (img.naturalHeight - lado) / 2,
      lado,
    })
    const { data: fila, error } = await supabase
      .from('personajes')
      .insert({ baraja_id: barajaId, numero, nombre })
      .select()
      .single()
    if (error) throw error

    let path: string | null = null
    try {
      path = await subirFoto(userId, barajaId, fila.id, foto)
      const { data, error: e2 } = await supabase
        .from('personajes')
        .update({ imagen_path: path })
        .eq('id', fila.id)
        .select()
        .single()
      if (e2) throw e2
      return data
    } catch (err) {
      // No dejar cartas a medias ni fotos huérfanas
      await supabase.from('personajes').delete().eq('id', fila.id)
      await borrarArchivos([path])
      throw err
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function importarFotos(
  userId: string,
  barajaId: number,
  existentes: Personaje[],
  archivos: File[],
  alCrear: (p: Personaje) => void,
  alAvanzar: (hechas: number, total: number) => void,
): Promise<ResultadoImportar> {
  const usados = new Set(existentes.map((p) => p.numero))
  const nombres = new Set(existentes.map((p) => clave(p.nombre)))
  const res: ResultadoImportar = { creadas: 0, repetidas: [], fallidas: [] }

  const pendientes: { archivo: File; numero: number | null; nombre: string }[] = []
  for (const archivo of [...archivos].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }))) {
    const leido = leerNombreArchivo(archivo.name)
    if (nombres.has(clave(leido.nombre))) {
      res.repetidas.push(leido.nombre)
      continue
    }
    nombres.add(clave(leido.nombre))
    // Se respeta el número del archivo si está libre
    const libre = leido.numero !== null && !usados.has(leido.numero)
    if (libre) usados.add(leido.numero!)
    pendientes.push({ archivo, nombre: leido.nombre, numero: libre ? leido.numero : null })
  }

  let siguiente = 1
  const total = pendientes.length
  let hechas = 0
  alAvanzar(0, total)
  for (const p of pendientes) {
    if (p.numero === null) {
      while (usados.has(siguiente)) siguiente++
      usados.add(siguiente)
      p.numero = siguiente
    }
    try {
      alCrear(await crearCarta(userId, barajaId, p.numero, p.nombre, p.archivo))
      res.creadas++
    } catch (err) {
      res.fallidas.push({ archivo: p.archivo.name, motivo: mensajeError(err) })
    }
    alAvanzar(++hechas, total)
  }
  return res
}
