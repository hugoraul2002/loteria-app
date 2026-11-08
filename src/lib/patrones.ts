// Misma lógica que `patron_completo` en el SQL, SOLO para resaltar en la interfaz.
// ⚠️ Nunca usar esto para decidir quién gana: eso lo decide el servidor con `reclamar_loteria`.
// Posiciones 0..n*n-1, fila por fila.

import type { ModoVictoria } from './database.types'

export const NOMBRE_MODO: Record<ModoVictoria, string> = {
  llena: 'Tabla llena',
  linea: 'Línea (fila, columna o diagonal)',
  esquinas: 'Las 4 esquinas',
  centro: 'Las 4 del centro',
}

/** Todas las combinaciones de casillas que hacen ganar en un modo. */
export function combinaciones(n: number, modo: ModoVictoria): number[][] {
  const todas = Array.from({ length: n * n }, (_, i) => i)
  switch (modo) {
    case 'llena':
      return [todas]
    case 'esquinas':
      return [[0, n - 1, n * (n - 1), n * n - 1]]
    case 'centro':
      return n === 4 ? [[5, 6, 9, 10]] : []
    case 'linea': {
      const filas = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c))
      const columnas = Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r * n + c))
      const diag = Array.from({ length: n }, (_, r) => r * n + r)
      const inversa = Array.from({ length: n }, (_, r) => r * n + (n - 1 - r))
      return [...filas, ...columnas, diag, inversa]
    }
  }
}

/**
 * Casillas (índices) del patrón ganador ya completo con las cartas que salieron,
 * o null si todavía no se completa. En "línea" devuelve la primera línea completa
 * (mismo orden que el SQL: filas, columnas, diagonales).
 */
export function casillasGanadoras(
  tabla: number[],
  cantadas: Iterable<number>,
  n: number,
  modo: ModoVictoria,
): number[] | null {
  if (tabla.length !== n * n) return null
  const salieron = new Set(cantadas)
  const ok = tabla.map((id) => salieron.has(id))
  return combinaciones(n, modo).find((comb) => comb.every((i) => ok[i])) ?? null
}

/** Casillas que forman el patrón, para el dibujito que explica el modo (en línea: la primera fila). */
export function casillasEjemplo(n: number, modo: ModoVictoria): Set<number> {
  return new Set(combinaciones(n, modo)[0] ?? [])
}
