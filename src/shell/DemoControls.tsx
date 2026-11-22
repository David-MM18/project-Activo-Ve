import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isFinalStep, nextDistinctRoute, nextStepWithinRoute } from '../routes'
import { useDemo } from '../store/useDemo'

export function DemoControls() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const step = useDemo((state) => state.step)
  const comparison = useDemo((state) => state.comparison)
  const toggleComparison = useDemo((state) => state.toggleComparison)
  const replay = useDemo((state) => state.replay)
  const start = useDemo((state) => state.start)
  const advanceInPlace = useDemo((state) => state.advanceInPlace)

  const handleReplay = useCallback(() => {
    replay()
    navigate('/')
  }, [navigate, replay])

  const handleNext = useCallback(() => {
    if (isFinalStep(step)) {
      handleReplay()
      return
    }
    if (step === 'idle') {
      start()
      navigate('/industria')
      return
    }
    const inPlace = nextStepWithinRoute(step)
    if (inPlace) {
      advanceInPlace(inPlace)
      return
    }
    navigate(nextDistinctRoute(pathname))
  }, [advanceInPlace, handleReplay, navigate, pathname, start, step])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return
      if (event.code === 'Space') {
        event.preventDefault()
        handleNext()
      }
      if (event.key.toLowerCase() === 'r') handleReplay()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleNext, handleReplay])

  return (
    <footer className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={handleNext}>
          {isFinalStep(step) ? '↺ Reiniciar demo' : 'Siguiente →'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={handleReplay}>
          ↺ Replay
        </button>
        <button
          type="button"
          className={`btn ${comparison ? 'btn-warn' : 'btn-ghost'}`}
          onClick={toggleComparison}
        >
          Comparar sin plataforma
        </button>
      </div>
      <div className="muted text-[11px]">Space = siguiente · R = replay</div>
    </footer>
  )
}
