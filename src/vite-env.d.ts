/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** IP de la laptop en la red local (solo en `npm run dev`; null en producción). Ver vite.config.ts */
declare const __IP_RED__: string | null
