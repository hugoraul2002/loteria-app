// Tipos escritos a mano a partir de supabase/migrations/0001_esquema_loteria.sql.
// Si cambias el esquema, actualízalos (o regenéralos con `npx supabase gen types typescript`).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type EstadoSala = 'lobby' | 'jugando' | 'pausa' | 'terminada'
type ModoVictoria = 'llena' | 'linea' | 'esquinas' | 'centro'

type FilaBaraja = { id: number; owner_id: string; nombre: string; created_at: string }
type FilaPersonaje = {
  id: number
  baraja_id: number
  numero: number
  nombre: string
  imagen_path: string | null
  verso: string | null
  audio_path: string | null
  created_at: string
}
type FilaSala = {
  id: number
  codigo: string
  anfitrion_id: string
  baraja_id: number
  estado: EstadoSala
  tamano_tabla: number
  modo_victoria: ModoVictoria
  ronda: number
  ganador_jugador_id: number | null
  cerrada: boolean
  created_at: string
}
type FilaJugador = {
  id: number
  sala_id: number
  user_id: string
  nombre: string
  tabla: number[] | null
  marcas: number[]
  created_at: string
}
type FilaCartaCantada = {
  id: number
  sala_id: number
  ronda: number
  personaje_id: number
  orden: number
  cantada_at: string
}
type FilaReclamo = {
  id: number
  sala_id: number
  ronda: number
  jugador_id: number
  valido: boolean
  created_at: string
}

/** Las tablas del juego solo se escriben por RPC: Insert/Update = never. */
type SoloLectura<R> = { Row: R; Insert: never; Update: never; Relationships: [] }

export type Database = {
  public: {
    Tables: {
      barajas: {
        Row: FilaBaraja
        Insert: { nombre: string; owner_id?: string }
        Update: { nombre?: string }
        Relationships: []
      }
      personajes: {
        Row: FilaPersonaje
        Insert: {
          baraja_id: number
          numero: number
          nombre: string
          imagen_path?: string | null
          verso?: string | null
          audio_path?: string | null
        }
        Update: {
          numero?: number
          nombre?: string
          imagen_path?: string | null
          verso?: string | null
          audio_path?: string | null
        }
        Relationships: []
      }
      salas: SoloLectura<FilaSala>
      jugadores: SoloLectura<FilaJugador>
      cartas_cantadas: SoloLectura<FilaCartaCantada>
      reclamos: SoloLectura<FilaReclamo>
    }
    Views: { [_ in never]: never }
    Functions: {
      crear_sala: {
        Args: { p_baraja_id: number; p_tamano?: number; p_modo?: ModoVictoria }
        Returns: FilaSala
      }
      unirse_sala: { Args: { p_codigo: string; p_nombre: string }; Returns: FilaJugador }
      generar_tabla: { Args: { p_sala_id: number }; Returns: number[] }
      elegir_tabla: { Args: { p_sala_id: number; p_tabla: number[] }; Returns: number[] }
      marcar: {
        Args: { p_sala_id: number; p_personaje_id: number; p_marcado: boolean }
        Returns: number[]
      }
      cambiar_estado: { Args: { p_sala_id: number; p_estado: EstadoSala }; Returns: FilaSala }
      configurar_ronda: {
        Args: { p_sala_id: number; p_tamano?: number; p_modo?: ModoVictoria }
        Returns: FilaSala
      }
      sacar_carta: { Args: { p_sala_id: number }; Returns: FilaCartaCantada | null }
      reclamar_loteria: { Args: { p_sala_id: number }; Returns: Json }
      nueva_ronda: {
        Args: { p_sala_id: number; p_tamano?: number; p_modo?: ModoVictoria }
        Returns: FilaSala
      }
      cerrar_sala: { Args: { p_sala_id: number }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Baraja = FilaBaraja
export type Personaje = FilaPersonaje
export type Sala = FilaSala
export type Jugador = FilaJugador
export type CartaCantada = FilaCartaCantada
export type Reclamo = FilaReclamo
export type { EstadoSala, ModoVictoria }

export type ResultadoReclamo = {
  valido: boolean
  motivo: 'gano' | 'faltan_cartas' | 'ya_hay_ganador' | 'ronda_no_activa'
  ganador_jugador_id: number | null
}

/** Mínimo de cartas para un tamaño de tabla (igual que _minimo_cartas en SQL). */
export const minimoCartas = (n: number) => n * n + 4
/** Recomendado para que las tablas se parezcan poco. */
export const recomendadoCartas = (n: number) => (n === 3 ? 25 : 30)
