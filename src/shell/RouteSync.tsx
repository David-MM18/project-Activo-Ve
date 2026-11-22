import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { routeToStep } from '../routes'
import { useDemo } from '../store/useDemo'

/** Único lugar que escribe el step cuando cambia la URL. */
export function RouteSync() {
  const { pathname } = useLocation()
  const goto = useDemo((state) => state.goto)

  useEffect(() => {
    goto(routeToStep(pathname))
  }, [pathname, goto])

  return null
}
