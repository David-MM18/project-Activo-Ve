import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './shell/AppShell'
import { IdlePage } from './pages/IdlePage'
import { IndustriaPage } from './pages/IndustriaPage'
import { ContratistasPage } from './pages/ContratistasPage'
import { LogisticsPage } from './pages/LogisticsPage'
import { CrossDockPage } from './pages/CrossDockPage'
import { RRHHPage } from './pages/RRHHPage'
import { ImpactPage } from './pages/ImpactPage'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<IdlePage />} />
          <Route path="/industria" element={<IndustriaPage />} />
          <Route path="/contratistas" element={<ContratistasPage />} />
          <Route path="/logistica" element={<LogisticsPage />} />
          <Route path="/cross-dock" element={<CrossDockPage />} />
          <Route path="/rrhh" element={<RRHHPage />} />
          <Route path="/impacto" element={<ImpactPage />} />
          <Route path="*" element={<Navigate to="/industria" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
