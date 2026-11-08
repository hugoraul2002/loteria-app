const ES_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/

/**
 * Origen que deben usar los teléfonos para entrar. Si el anfitrión abrió la app como "localhost"
 * (en desarrollo), se usa la IP de la laptop en el Wi-Fi para que el QR funcione.
 */
export function origenParaTelefonos(): { origen: string; esLocalSinRed: boolean } {
  const { protocol, hostname, port, origin } = window.location
  if (!ES_LOCAL.test(hostname)) return { origen: origin, esLocalSinRed: false }
  if (__IP_RED__) return { origen: `${protocol}//${__IP_RED__}${port ? `:${port}` : ''}`, esLocalSinRed: false }
  return { origen: origin, esLocalSinRed: true }
}

/** URL que va en el QR: abre el inicio con el código ya escrito. */
export function urlParaUnirse(codigo: string): string {
  return `${origenParaTelefonos().origen}/?c=${encodeURIComponent(codigo)}`
}
