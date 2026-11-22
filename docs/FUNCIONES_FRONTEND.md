# Inventario de funciones del frontend — ActivoVE / Corredor Central

Contrato de integración para los 6 dueños. **Nadie escribe una función que ya existe en otro archivo.**

---

## 0. Reglas de oro

| Regla | Detalle |
|---|---|
| La URL manda en cambios de página | `RouteSync` llama a `goto(step)` al cambiar de ruta |
| La acción manda dentro de una misma ruta | `chooseWorkshop()` → `blocked`; `chooseBackhaul()` → `transit` |
| El contador vive en el shell | `AppShell` tiene el único `setInterval`; ninguna página genera timers del costo |
| Cero `fetch` | Todo dato sale de `src/data/seed.ts` a través del store |
| Un archivo, un dueño | No se importa código de otra página |
| Estilos | Solo Tailwind + tokens de `src/index.css` |

---

## 1. Mapa de propiedad

| # | Dueño | Ruta | Track | Pasos | Lee | Escribe |
|---|---|---|---|---|---|---|
| 1 | Industria | `/industria` | 01 Industria | `incident` | `hourlyCost`, `step` | `start`, `setHourlyCost` |
| 2 | Contratistas | `/contratistas` | 05 Contratistas | `workshop`, `blocked` | `workshops`, `selectedWorkshop` | `chooseWorkshop` |
| 3 | Logística | `/logistica` | 01 Logística | `backhaul`, `transit` | `backhauls`, `selectedBackhaul` | `chooseBackhaul` + `CorridorMap.tsx` |
| 4 | Bienes Raíces | `/cross-dock` | 03 Inmobiliario | `crossdock` | `facility` | nada |
| 5 | RRHH | `/rrhh` | 04 RRHH | `install` | `technician` | nada |
| 6 | Integrador | `/impacto` | todos | `resolved`, `dispatched` | `useImpact()` | `replay`, shell completo |

---

## 2. Contrato global — Dueño 0

### Acciones (`src/store/useDemo.ts`)

| Acción | Firma | Comportamiento |
|---|---|---|
| `tick` | `() => void` | Actualiza `now`; la llama el intervalo del shell |
| `start` | `() => void` | `step='incident'`, inicia `runningSince`, empuja evento |
| `setHourlyCost` | `(n: number) => void` | Clamp `500…10.000` |
| `chooseWorkshop` | `(id: string) => void` | Setea `selectedWorkshop` y `step='blocked'` |
| `chooseBackhaul` | `(id: string) => void` | Setea `selectedBackhaul` y `step='transit'` |
| `advanceInPlace` | `(step: Step) => void` | Transición sin cambio de URL (`blocked`, `transit`, `dispatched`) |
| `goto` | `(step: Step) => void` | Idempotente. Congela el contador en `resolved`. **Solo `RouteSync`** |
| `replay` | `() => void` | Reset total |
| `toggleComparison` | `() => void` | Modo "sin plataforma" |

### Selectores

```ts
useCostState()   // { elapsedMs, currentCost, paused, hourlyCost }
useImpact()      // { avoidedCost, hoursAvoided, freightSaved, activeTracks }
useCurrentStage()// { label, track, owner }
```

Cálculo sin deriva:

```ts
elapsedMs   = accumulatedMs + (runningSince ? now - runningSince : 0)
currentCost = (hourlyCost / 3_600_000) * elapsedMs * DEMO_SPEED // 240
```

### Librerías puras

```ts
scoreWorkshop(w: WorkshopInput): number
scoreBackhaul(b: BackhaulInput, target?: RouteCode): number
discountedFare(b: BackhaulInput, rate?: number): number   // 0.5
freightSaving(b: BackhaulInput): number
money(n), hours(n), pct(n)
```

### Rutas (`src/routes.ts`)

```ts
routeToStep(path), stepToRoute(step), nextDistinctRoute(path),
nextStepWithinRoute(step), isFinalStep(step)
```

Orden: `/industria` → `/contratistas` (×2) → `/logistica` (×2) → `/cross-dock` → `/rrhh` → `/impacto` (×2).

---

## 3. Funciones por dueño

### Industria · `src/pages/IndustriaPage.tsx`
- `PAGE_META`, `IndustriaPage`, `Row`
- `handleCostChange(raw)`:extrae dígitos y llama `setHourlyCost`
- `handleStart()`: llama `start()`

### Contratistas · `src/pages/ContratistasPage.tsx`
- `PAGE_META`, `ContratistasPage`, `Metric`, `Fact`
- Ordenamiento local: `[...workshops].sort((a,b) => b.score - a.score)`
- Botón **Asignar** → `chooseWorkshop(id)` → aparece el bloqueo sin cambiar de URL

### Logística · `src/pages/LogisticsPage.tsx` + `src/components/CorridorMap.tsx`
- `PAGE_META`, `LogisticsPage`, `Metric`, `Fact`
- Botón **Reservar** → `chooseBackhaul(id)` → `transit`
- `CorridorMap`: dibuja los dos tramos, resalta el activo y anima el camión con `transform` + transición CSS de 1.8 s; en `dispatched` reutiliza la ruta `VLN→CAC`

### Bienes Raíces · `src/pages/CrossDockPage.tsx`
- `PAGE_META`, `CrossDockPage`, `Bar`
- Solo lectura de `facility`; barras de recibido / resguardado / consolidado

### RRHH · `src/pages/RRHHPage.tsx`
- `PAGE_META`, `RRHHPage`
- `CHECKLIST` con animación escalonada (`animationDelay`)

### Integrador · `src/pages/ImpactPage.tsx` + `src/shell/*`
- `PAGE_META`, `ImpactPage`, `Card`
- `AppShell`: intervalo único, grid 3 columnas, overlay de comparación
- `RouteSync`, `TopBar`, `Timeline`, `ImpactPanel`, `TrackBadges`, `DemoControls`, `PageHeader`
- `DemoControls`: `Space` = siguiente, `R` = replay, salta rutas duplicadas

---

## 4. Datos semilla (`src/data/seed.ts`)

```ts
workshops: [
  { id:'w1', name:'Tornería Central', etaHours:18, distanceKm:6,  reliability:.96, capability:.99, availability:.95,
    missingInput:'Bloque de acero AISI 4140 · ubicación: Caracas' },
  { id:'w2', name:'Metalmecánica Norte', etaHours:26, distanceKm:14, reliability:.88, capability:.86, availability:.8 },
  { id:'w3', name:'Talleres Río', etaHours:34, distanceKm:21, reliability:.79, capability:.78, availability:.7 },
]

backhauls: [
  { id:'b1', carrier:'Transportes ARC', route:'CAC→VLN', freePct:.40, etaHours:4, referenceFare:840, rating:4.8 },
  { id:'b2', carrier:'Carga Unión',     route:'PC→VLN',  freePct:.15, etaHours:9, referenceFare:700, rating:4.3 },
]

facility:   { name:'Pulmón Valencia Sur', holdHours:6, pallets:2, received:100, stored:65, consolidated:35 }
technician: { name:'Ing. R. Mendoza', certification:'ISO 9001 · Intervención en planta', etaHours:1 }
hourlyCost: 3600 · DEMO_SPEED: 240 · 72 h sin plataforma / 24 h con plataforma
```

---

## 5. Comandos

```bash
npm install
npm run dev      # http://localhost:5173/#/industria
npm run build    # tsc --noEmit && vite build
npm run preview
```

HashRouter: recargar cualquier ruta funciona sin configuración del servidor.
