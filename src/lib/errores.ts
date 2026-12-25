/** Códigos de error del servidor → mensajes amables en español. */
const MENSAJES: Record<string, string> = {
  // RPC del juego (supabase/migrations/0001_esquema_loteria.sql)
  NO_AUTENTICADO: 'Tu sesión se cerró. Recarga la página para volver a entrar.',
  SALA_NO_EXISTE: 'No encontramos esa sala. Revisa el código (son 4 letras).',
  SOLO_ANFITRION: 'Solo el anfitrión puede hacer eso.',
  SOLO_EN_LOBBY: 'Eso solo se puede cambiar antes de empezar la ronda.',
  BARAJA_MUY_PEQUENA: 'La baraja tiene muy pocas cartas para ese tamaño de tabla.',
  BARAJA_NO_ES_TUYA: 'Esa baraja no es tuya.',
  JUEGO_NO_ACTIVO: 'El juego no está activo en este momento.',
  NO_ERES_JUGADOR: 'No estás en esta sala. Vuelve a entrar con el código.',
  NO_ERES_MIEMBRO: 'No estás en esta sala. Vuelve a entrar con el código.',
  NO_SE_PUDO_GENERAR_CODIGO: 'No pudimos crear el código de la sala. Intenta otra vez.',
  NO_SE_PUEDE_MARCAR: 'Ahorita no se puede marcar esa casilla.',
  RONDA_TERMINADA: 'Esta ronda ya terminó.',
  TABLA_CON_CARTAS_AJENAS: 'Esa tabla tiene cartas que no son de esta baraja.',
  TABLA_CON_REPETIDOS: 'Esa tabla tiene cartas repetidas.',
  TABLA_TAMANO_INVALIDO: 'Esa tabla no es del tamaño correcto.',
  TRANSICION_INVALIDA: 'No se puede cambiar a ese estado ahora.',

  // Postgres
  '23505': 'Ya existe una carta con ese número en la baraja.',
  '23503': 'No se puede borrar: esta baraja ya se usó en una sala.',
  '23514': 'Revisa los datos: el nombre no puede quedar vacío ni ser demasiado largo.',
  '42501': 'No tienes permiso para hacer eso.',
}

type ErrorLike = { message?: string; code?: string } | null | undefined

/** Traduce un error de Supabase (RPC, tabla, storage o auth) a un mensaje para la familia. */
export function mensajeError(err: unknown): string {
  const e = err as ErrorLike
  const texto = e?.message ?? (typeof err === 'string' ? err : '')

  // Los RPC lanzan "CODIGO" o "CODIGO: detalle"
  const m = texto.match(/^([A-Z_]{4,})(?::\s*(.*))?$/)
  const codigo = m?.[1]
  if (codigo && MENSAJES[codigo]) {
    if (codigo === 'BARAJA_MUY_PEQUENA' && m?.[2]) return `La baraja tiene muy pocas cartas: ${m[2]}.`
    return MENSAJES[codigo]
  }
  if (e?.code && MENSAJES[e.code]) return MENSAJES[e.code]!

  if (/rate limit|too many|security purposes/i.test(texto))
    return 'Demasiados intentos. Espera unos minutos y vuelve a intentar.'
  if (/invalid login credentials/i.test(texto)) return 'Correo o contraseña incorrectos.'
  if (/email not confirmed/i.test(texto))
    return 'Ese correo no está confirmado. En Supabase → Authentication → Users, confírmalo o créalo con “Auto Confirm User”.'
  if (/failed to fetch|networkerror|load failed/i.test(texto))
    return 'Sin conexión a internet. Revisa tu señal e intenta de nuevo.'
  if (/row-level security/i.test(texto))
    return 'No tienes permiso para hacer eso. ¿Entraste con tu correo de administrador?'
  if (/jwt|refresh token|session.*(missing|expired)|not authenticated/i.test(texto))
    return 'Tu sesión expiró. Recarga la página para volver a entrar.'
  if (/payload too large|maximum allowed size|entity too large/i.test(texto))
    return 'El archivo es demasiado grande. Prueba con otro más pequeño.'
  if (/timeout|timed out|aborted/i.test(texto))
    return 'El servidor tardó mucho en responder. Intenta de nuevo.'
  if (/\b5\d\d\b|internal server error|service unavailable|bad gateway/i.test(texto))
    return 'El servidor está ocupado. Espera un momento e intenta de nuevo.'

  return texto ? `Algo salió mal. Intenta de nuevo. (${texto})` : 'Algo salió mal. Intenta de nuevo.'
}
