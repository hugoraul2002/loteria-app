// SOLO PARA DESARROLLO: genera una baraja de prueba con 30 cartas e imágenes dibujadas en canvas.
// El botón que la usa solo aparece con `npm run dev` (import.meta.env.DEV).

import { supabase } from './supabase'
import { comprimirCanvas, LADO_FOTO, subirFoto } from './imagenes'

type CartaPrueba = { nombre: string; emoji: string; color: string; verso: string }

const CARTAS: CartaPrueba[] = [
  { nombre: 'El Abuelo', emoji: '👴', color: '#233d91', verso: 'El que cuenta la misma historia y todos se ríen como la primera vez.' },
  { nombre: 'La Abuela', emoji: '👵', color: '#e4007c', verso: 'Te sirve tres platos y luego pregunta si ya comiste.' },
  { nombre: 'La Tía Rosa', emoji: '🌹', color: '#c8102e', verso: 'Llega tarde, pero siempre con tamales.' },
  { nombre: 'El Tío Beto', emoji: '🍖', color: '#6b3e1f', verso: 'El rey de la parrilla, nadie le toca las pinzas.' },
  { nombre: 'El Primo Juan', emoji: '⚽', color: '#1f8a4c', verso: 'Juega fútbol en la calle con zapatos de fiesta.' },
  { nombre: 'La Prima Lupe', emoji: '💃', color: '#e0a526', verso: 'Primera en la pista y última en irse.' },
  { nombre: 'El Bebé', emoji: '👶', color: '#0e8a8a', verso: 'Duerme en toda la fiesta y despierta a la hora del pastel.' },
  { nombre: 'Firulais', emoji: '🐕', color: '#d9531e', verso: 'El que se roba la carne del asador cuando nadie ve.' },
  { nombre: 'Michi', emoji: '🐈', color: '#2a1a12', verso: 'Ignora a todos menos al que le tiene alergia.' },
  { nombre: 'Mamá', emoji: '🙋‍♀️', color: '#e4007c', verso: '¿Y tú ya le hablaste a tu abuela?' },
  { nombre: 'Papá', emoji: '🧔', color: '#233d91', verso: 'Apaga la luz, que no soy accionista de la luz.' },
  { nombre: 'El Compadre', emoji: '🤠', color: '#6b3e1f', verso: 'Ese sombrero lo trae desde la boda del 98.' },
  { nombre: 'La Comadre', emoji: '☕', color: '#c8102e', verso: 'Con un cafecito te cuenta el chisme de toda la colonia.' },
  { nombre: 'El Pastel', emoji: '🎂', color: '#e0a526', verso: '¡Que le muerda, que le muerda!' },
  { nombre: 'La Piñata', emoji: '🪅', color: '#1f8a4c', verso: 'Dale, dale, dale, no pierdas el tino.' },
  { nombre: 'El Mariachi', emoji: '🎺', color: '#2a1a12', verso: 'Toca las mañanitas aunque nadie cumpla años.' },
  { nombre: 'Los Tamales', emoji: '🫔', color: '#d9531e', verso: 'De rajas, de verde, de rojo y de dulce para el café.' },
  { nombre: 'El Pozole', emoji: '🍲', color: '#c8102e', verso: 'Con su rabanito, su lechuga y su orégano.' },
  { nombre: 'La Guitarra', emoji: '🎸', color: '#6b3e1f', verso: 'Siempre sale a las dos de la mañana.' },
  { nombre: 'El Sol', emoji: '☀️', color: '#e0a526', verso: 'La cobija de los pobres.' },
  { nombre: 'La Luna', emoji: '🌙', color: '#233d91', verso: 'El farol de los enamorados.' },
  { nombre: 'El Coche del Tío', emoji: '🚗', color: '#0e8a8a', verso: 'Arranca a la tercera, pero arranca.' },
  { nombre: 'La Tele', emoji: '📺', color: '#2a1a12', verso: 'Donde se ve el partido a todo volumen.' },
  { nombre: 'El Celular', emoji: '📱', color: '#e4007c', verso: 'Abuela, se aprieta aquí… no, aquí.' },
  { nombre: 'La Foto Familiar', emoji: '📸', color: '#1f8a4c', verso: '¡Todos digan whisky! Uno más, que el tío cerró los ojos.' },
  { nombre: 'El Gallo', emoji: '🐓', color: '#d9531e', verso: 'El que le cantó a San Pedro no le volverá a cantar.' },
  { nombre: 'La Sandía', emoji: '🍉', color: '#1f8a4c', verso: 'La gorda que al reír le salen las semillas.' },
  { nombre: 'El Corazón', emoji: '❤️', color: '#c8102e', verso: 'No me extrañes, corazón, que regreso en el camión.' },
  { nombre: 'La Estrella', emoji: '⭐', color: '#233d91', verso: 'La guía de los marineros.' },
  { nombre: 'El Nopal', emoji: '🌵', color: '#1f8a4c', verso: 'Al nopal lo van a ver nomás cuando tiene tunas.' },
]

/** Dibuja una ilustración estilo lotería: fondo de color con rayos de sol y el emoji grande. */
function dibujar(c: CartaPrueba): HTMLCanvasElement {
  const L = LADO_FOTO
  const canvas = document.createElement('canvas')
  canvas.width = L
  canvas.height = L
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = c.color
  ctx.fillRect(0, 0, L, L)

  // Rayos
  ctx.save()
  ctx.translate(L / 2, L / 2)
  ctx.fillStyle = 'rgba(255,255,255,0.13)'
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-L * 0.08, -L)
    ctx.lineTo(L * 0.08, -L)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Círculo crema detrás del emoji
  ctx.fillStyle = '#fbf3e0'
  ctx.beginPath()
  ctx.arc(L / 2, L / 2, L * 0.33, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 8
  ctx.strokeStyle = '#2a1a12'
  ctx.stroke()

  ctx.font = `${Math.round(L * 0.42)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(c.emoji, L / 2, L / 2 + L * 0.03)
  return canvas
}

/** Crea la baraja "Baraja de prueba" con 30 cartas, sus imágenes y versos. Devuelve el id. */
export async function crearBarajaDePrueba(
  userId: string,
  alAvanzar: (texto: string) => void,
): Promise<number> {
  alAvanzar('Creando baraja…')
  const hora = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  const { data: baraja, error } = await supabase
    .from('barajas')
    .insert({ nombre: `Baraja de prueba ${hora}` })
    .select()
    .single()
  if (error) throw error

  const { data: personajes, error: e2 } = await supabase
    .from('personajes')
    .insert(
      CARTAS.map((c, i) => ({ baraja_id: baraja.id, numero: i + 1, nombre: c.nombre, verso: c.verso })),
    )
    .select()
  if (e2) throw e2

  // Subir imágenes de 5 en 5
  const barajaId = baraja.id
  const total = personajes.length
  let listas = 0
  const pendientes = [...personajes]
  async function trabajador() {
    for (let p = pendientes.shift(); p; p = pendientes.shift()) {
      const carta = CARTAS[p.numero - 1]!
      const foto = await comprimirCanvas(dibujar(carta))
      const path = await subirFoto(userId, barajaId, p.id, foto)
      const { error: e3 } = await supabase.from('personajes').update({ imagen_path: path }).eq('id', p.id)
      if (e3) throw e3
      listas++
      alAvanzar(`Subiendo imágenes… ${listas}/${total}`)
    }
  }
  await Promise.all(Array.from({ length: 5 }, trabajador))
  return barajaId
}
