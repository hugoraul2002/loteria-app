import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import './lib/apariencia' // aplica la piel guardada (index.html ya lo hizo antes de pintar)
import Inicio from './pages/Inicio'
import ErrorBoundary from './components/ErrorBoundary'
import SelectorApariencia from './components/SelectorApariencia'

// Las páginas del administrador se cargan aparte: los jugadores no las descargan.
const Admin = lazy(() => import('./pages/AdminRutas'))
const Anfitrion = lazy(() => import('./pages/Anfitrion'))
const SalaJugador = lazy(() => import('./pages/SalaJugador'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <SelectorApariencia />
      <Suspense fallback={<p className="p-10 text-center text-xl font-semibold">Cargando…</p>}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/sala/:codigo" element={<SalaJugador />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="/anfitrion/:codigo" element={<Anfitrion />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
