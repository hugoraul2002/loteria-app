import { Navigate, Route, Routes } from 'react-router-dom'
import { RequiereAdmin } from '../components/AdminLayout'
import AdminBarajas from './AdminBarajas'
import AdminBaraja from './AdminBaraja'
import ImprimirTablas from './ImprimirTablas'

/** Rutas bajo /admin. Todas requieren sesión con correo. */
export default function AdminRutas() {
  return (
    <RequiereAdmin>
      {(sesion) => (
        <Routes>
          <Route index element={<AdminBarajas sesion={sesion} />} />
          <Route path="baraja/:id" element={<AdminBaraja key={sesion.user.id} sesion={sesion} />} />
          <Route path="baraja/:id/imprimir" element={<ImprimirTablas sesion={sesion} />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      )}
    </RequiereAdmin>
  )
}
