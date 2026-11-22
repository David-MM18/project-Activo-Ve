import { useEffect, useMemo, useState } from 'react'
import { useDemo } from '../store/useDemo'
import type { NodeCode, RouteCode } from '../types'

interface CorridorMapProps {
  activeRoute?: RouteCode
  progress?: number
}

interface Point {
  x: number
  y: number
}

const NODES: Record<NodeCode, Point & { label: string }> = {
  PC: { x: 110, y: 330, label: 'Puerto Cabello' },
  VLN: { x: 400, y: 190, label: 'Valencia' },
  CAC: { x: 700, y: 110, label: 'Caracas' },
}

const CONTROLS: Record<string, Point> = {
  'PC-VLN': { x: 250, y: 235 },
  'CAC-VLN': { x: 555, y: 155 },
}

function endpoints(route: RouteCode): { from: Point; to: Point; control: Point } {
  const [fromCode, toCode] = route.split('→') as [NodeCode, NodeCode]
  const controlKey = fromCode === 'PC' || toCode === 'PC' ? 'PC-VLN' : 'CAC-VLN'
  return { from: NODES[fromCode], to: NODES[toCode], control: CONTROLS[controlKey] }
}

function quad(from: Point, control: Point, to: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  }
}

function pathFor(route: RouteCode): string {
  const { from, to, control } = endpoints(route)
  return `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}`
}

export function CorridorMap({ activeRoute, progress }: CorridorMapProps) {
  const step = useDemo((state) => state.step)
  const selectedBackhaulId = useDemo((state) => state.selectedBackhaul)
  const backhauls = useDemo((state) => state.backhauls)

  const selected = backhauls.find((item) => item.id === selectedBackhaulId)
  const route: RouteCode = activeRoute ?? (step === 'dispatched' ? 'VLN→CAC' : selected?.route ?? 'CAC→VLN')

  const [internalProgress, setInternalProgress] = useState(0)

  useEffect(() => {
    if (step === 'transit' || step === 'dispatched') {
      setInternalProgress(0)
      const id = window.setTimeout(() => setInternalProgress(100), 140)
      return () => window.clearTimeout(id)
    }
    setInternalProgress(0)
  }, [step])

  const value = progress ?? internalProgress
  const position = useMemo(() => {
    const { from, to, control } = endpoints(route)
    return quad(from, control, to, value / 100)
  }, [route, value])

  const highlightFirst = route === 'PC→VLN' || route === 'VLN→PC'
  const firstPath = pathFor('PC→VLN')
  const secondPath = pathFor('VLN→CAC')

  return (
    <section className="panel p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="kicker">Corredor central</div>
        <span className="chip muted">{route}</span>
      </div>

      <svg viewBox="0 0 800 420" className="h-[190px] w-full" role="img" aria-label="Mapa del corredor Puerto Cabello - Valencia - Caracas">
        <defs>
          <linearGradient id="routeGlow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        <path d={firstPath} fill="none" stroke="#1f2d44" strokeWidth="10" strokeLinecap="round" />
        <path d={secondPath} fill="none" stroke="#1f2d44" strokeWidth="10" strokeLinecap="round" />

        <path
          d={firstPath}
          fill="none"
          stroke="url(#routeGlow)"
          strokeWidth={highlightFirst ? 5 : 2}
          strokeLinecap="round"
          strokeDasharray={highlightFirst ? undefined : '6 10'}
        />
        <path
          d={secondPath}
          fill="none"
          stroke="url(#routeGlow)"
          strokeWidth={!highlightFirst ? 5 : 2}
          strokeLinecap="round"
          strokeDasharray={!highlightFirst ? undefined : '6 10'}
        />

        {(Object.keys(NODES) as NodeCode[]).map((code) => {
          const node = NODES[code]
          return (
            <g key={code}>
              <circle cx={node.x} cy={node.y} r="11" fill="#0b1220" stroke="#22d3ee" strokeWidth="2" />
              <circle cx={node.x} cy={node.y} r="4" fill="#22d3ee" />
              <text
                x={node.x}
                y={node.y + 28}
                fill="#e6edf7"
                fontSize="15"
                fontWeight="600"
                textAnchor="middle"
              >
                {node.label}
              </text>
            </g>
          )
        })}

        {(step === 'transit' || step === 'dispatched') && (
          <g
            className="truck-marker"
            style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
          >
            <circle r="18" fill="rgba(34,211,238,0.12)" />
            <rect x="-13" y="-9" width="20" height="14" rx="3" fill="#22d3ee" />
            <rect x="7" y="-5" width="9" height="10" rx="2" fill="#e6edf7" />
            <circle cx="-7" cy="9" r="3" fill="#04121b" />
            <circle cx="10" cy="9" r="3" fill="#04121b" />
          </g>
        )}
      </svg>

      <div className="muted mt-1 text-[11px]">
        {step === 'transit' ? 'Insumo en ruta hacia el taller' : step === 'dispatched' ? 'Lote terminado en retorno inverso' : 'Espacio de retorno disponible'}
      </div>
    </section>
  )
}
