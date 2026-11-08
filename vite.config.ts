import { networkInterfaces } from 'node:os'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * IP de la computadora en la red local (Wi-Fi/Ethernet), ignorando adaptadores virtuales.
 * Solo se usa en desarrollo: si el anfitrión abre la app en "localhost", el QR usa esta IP
 * para que los teléfonos puedan entrar.
 */
function ipDeRedLocal(): string | null {
  const virtuales = /vmware|virtual|vbox|hyper-v|wsl|vethernet|loopback|docker|tailscale|zerotier/i
  const candidatas: { nombre: string; ip: string }[] = []
  for (const [nombre, direcciones] of Object.entries(networkInterfaces())) {
    if (virtuales.test(nombre)) continue
    for (const d of direcciones ?? []) {
      if (d.family === 'IPv4' && !d.internal) candidatas.push({ nombre, ip: d.address })
    }
  }
  const preferida =
    candidatas.find((c) => /wi-?fi|wlan|wireless/i.test(c.nombre)) ??
    candidatas.find((c) => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(c.ip)) ??
    candidatas[0]
  return preferida?.ip ?? null
}

export default defineConfig(({ command }) => ({
  define: {
    __IP_RED__: JSON.stringify(command === 'serve' ? ipDeRedLocal() : null),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Lotería Familiar',
        short_name: 'Lotería',
        description: 'Lotería mexicana con la familia, en tiempo real.',
        lang: 'es-MX',
        start_url: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fbf3e0',
        theme_color: '#c8102e',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: { host: true },
}))
