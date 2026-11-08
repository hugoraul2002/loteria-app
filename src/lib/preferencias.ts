// Preferencias en localStorage. NUNCA guardar aquí estado del juego (eso vive en la base).
// Todo va en try/catch: Safari en modo privado y otros navegadores pueden bloquear el almacenamiento.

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
    /* sin almacenamiento: no pasa nada */
  }
}

const CODIGO = 'loteria.ultimoCodigo'
const NOMBRE = 'loteria.ultimoNombre'

export const ultimoCodigo = () => leer(CODIGO)
export const ultimoNombre = () => leer(NOMBRE)
export function guardarEntrada(codigo: string, nombre: string) {
  escribir(CODIGO, codigo)
  escribir(NOMBRE, nombre)
}

/** Normaliza lo que escribe el jugador: solo letras, mayúsculas, máximo 4. */
export function limpiarCodigo(texto: string): string {
  return texto
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z]/g, '')
    .slice(0, 4)
}
