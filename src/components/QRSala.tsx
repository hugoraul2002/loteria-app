import { QRCodeSVG } from 'qrcode.react'
import { origenParaTelefonos, urlParaUnirse } from '../lib/urlSala'

/** QR para entrar a la sala con el código ya escrito, más la dirección en texto. */
export default function QRSala({ codigo, className = '' }: { codigo: string; className?: string }) {
  const url = urlParaUnirse(codigo)
  const { esLocalSinRed } = origenParaTelefonos()
  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      <div className="rounded-2xl border-4 border-tinta bg-white p-3 moderna:rounded-3xl moderna:border moderna:border-white moderna:p-4 moderna:shadow-[0_12px_30px_-10px_rgb(15_23_42/0.35)]">
        <QRCodeSVG
          value={url}
          size={512}
          level="M"
          marginSize={0}
          className="h-auto w-[min(26vw,40vh)]"
          title={`Entrar a la sala ${codigo}`}
        />
      </div>
      <p className="max-w-full font-mono text-[clamp(0.8rem,1.4vw,1.2rem)] break-all text-tinta/80">
        {url.replace(/^https?:\/\//, '')}
      </p>
      {esLocalSinRed && (
        <p className="max-w-sm rounded-lg bg-rojo/10 px-3 py-2 text-center text-sm font-semibold text-rojo">
          Esta pantalla está abierta como “localhost” y no encontramos la IP de tu Wi-Fi: los teléfonos no
          podrán usar este QR.
        </p>
      )}
    </div>
  )
}
