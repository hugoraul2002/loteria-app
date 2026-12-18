import { Component, type ReactNode } from 'react'

type Estado = { error: Error | null }

/** Si algo se rompe en pantalla, en vez de una página en blanco muestra un aviso amable con "Recargar". */
export default class ErrorBoundary extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { error: null }

  static getDerivedStateFromError(error: Error): Estado {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('Error en la app:', error)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    // Tras publicar una versión nueva, los archivos viejos ya no existen: basta con recargar.
    const versionNueva = /dynamically imported module|Failed to fetch|Importing a module script failed|ChunkLoadError/i.test(
      error.message,
    )

    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="font-cartel text-5xl text-rojo">¡Ups!</p>
        <p className="max-w-md text-xl">
          {versionNueva
            ? 'Hay una versión nueva de la lotería o se fue el internet un momento. Recarga para seguir.'
            : 'Algo se nos atoró. Recarga la página: tu sala y tu tabla te esperan.'}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="min-h-16 rounded-2xl bg-rojo px-8 text-2xl font-extrabold text-white shadow-lg moderna:boton-vivo"
        >
          🔄 Recargar
        </button>
        <details className="max-w-md text-sm text-tinta/50">
          <summary>Detalle técnico</summary>
          <code className="break-words">{error.message}</code>
        </details>
      </main>
    )
  }
}
