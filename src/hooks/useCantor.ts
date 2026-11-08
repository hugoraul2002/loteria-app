import { useCallback, useEffect, useState } from 'react'
import {
  alCambiarDesbloqueo,
  alCambiarVoces,
  audioDesbloqueado,
  cantar,
  desbloquearAudio,
  hablar,
  vocesEnEspanol,
  type CartaParaCantar,
} from '../lib/audio'

const CLAVE_VOZ = 'loteria.voz'
const CLAVE_SILENCIO = 'loteria.silencio'

function leer(clave: string) {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}
function escribir(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}

/** Estado del cantor en la pantalla del anfitrión: voces, voz elegida, silencio y desbloqueo. */
export function useCantor() {
  const [voces, setVoces] = useState<SpeechSynthesisVoice[]>(vocesEnEspanol)
  const [vozId, setVozIdState] = useState<string | null>(() => leer(CLAVE_VOZ))
  const [silencio, setSilencioState] = useState(() => leer(CLAVE_SILENCIO) === '1')
  const [desbloqueado, setDesbloqueado] = useState(audioDesbloqueado)

  useEffect(() => alCambiarVoces(() => setVoces(vocesEnEspanol())), [])
  useEffect(() => alCambiarDesbloqueo(() => setDesbloqueado(audioDesbloqueado())), [])

  // La voz guardada si sigue existiendo; si no, la primera en español (México primero)
  const voz = voces.find((v) => v.voiceURI === vozId) ?? voces[0] ?? null

  const setVozId = useCallback((id: string) => {
    setVozIdState(id)
    escribir(CLAVE_VOZ, id)
  }, [])

  const setSilencio = useCallback((v: boolean) => {
    setSilencioState(v)
    escribir(CLAVE_SILENCIO, v ? '1' : '0')
  }, [])

  const cantarCarta = useCallback(
    (c: CartaParaCantar) => {
      if (!silencio) cantar(c, voz)
    },
    [silencio, voz],
  )

  const probar = useCallback(() => {
    desbloquearAudio()
    hablar('Corre y se va, con la lotería familiar.', voz)
  }, [voz])

  return {
    voces,
    voz,
    setVozId,
    silencio,
    setSilencio,
    desbloqueado,
    desbloquear: desbloquearAudio,
    cantar: cantarCarta,
    probar,
  }
}

export type Cantor = ReturnType<typeof useCantor>
