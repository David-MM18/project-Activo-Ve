# ActivoVE · Corredor Central

Plataforma B2B (demo de hackathon) que conecta la capacidad industrial y de mantenimiento de Valencia con el flete de retorno del corredor **Puerto Cabello – Valencia – Caracas**. Un solo incidente encadena cinco tracks: industria, contratistas, logística, bienes raíces y RRHH.

---

## 1. Estado real del proyecto

| Capa | Estado | Detalle |
|---|---|---|
| **Frontend** | ✅ Implementado | React + Vite + TypeScript + Tailwind v4 + Zustand. 7 rutas, store global, mapa SVG, contador de parada. Corre 100 % local con datos semilla. |
| **Backend / Supabase** | ⚠️ Vacío | `supabase/functions/index.ts` existe pero está vacío. No hay `supabase/config.toml`, no hay cliente Supabase en `package.json` y no hay variables de entorno. **Por eso hoy no existe ninguna conexión frontend ↔ backend que probar.** |
| **Datos** | ✅ Semilla local | `src/data/seed.ts` contiene incidente, talleres, camiones, galpón y técnico. Es el único punto de entrada de datos del demo. |

> El demo **no depende del backend**. Si algún integrante reporta "el backend no conecta", es correcto: todavía no hay código ni configuración de backend. No hace falta cambiar el frontend para que la demo funcione.

---

## 2. Arranque

Requiere **Node 20 LTS** o superior.

```powershell
cd C:\Users\gjuni\Activo-VE\project-Activo-Ve
npm install
npm run dev
```

Abrir `http://localhost:5173/`. Se usa `HashRouter`, así que recargar `#/logistica` o cualquier otra ruta funciona sin configurar el servidor.

```powershell
npm run build    # tsc --noEmit && vite build
npm run preview  # sirve el build estático
```

> En la máquina donde se generó este código **no estaba instalado Node/npm**, por lo que `npm install` y `npm run build` no se ejecutaron. Las rutas relativas de import se verificaron estáticamente y todas resuelven. Instala Node y corre el build antes del demo.

---

## 3. Mapa de conexiones internas

```text
HashRouter (App.tsx)
   │
   ├─ AppShell ────────────── intervalo ÚNICO del contador (tick)
   │    ├─ RouteSync ──────── URL  →  goto(step)
   │    ├─ TopBar ─────────── useCostState() → $ en vivo
   │    ├─ Timeline ───────── STEP_INDEX → hitos done/active/pending
   │    ├─ ImpactPanel ────── useImpact()
   │    ├─ CorridorMap ────── step + selectedBackhaul → camión animado
   │    ├─ TrackBadges ────── useImpact().activeTracks
   │    ├─ <Outlet/> ──────── 7 páginas, una por dueño
   │    └─ DemoControls ───── Siguiente / Replay / Space / R
   │
   ├─ store/useDemo.ts ────── único estado global
   ├─ data/seed.ts ────────── única fuente de datos
   └─ lib/ ────────────────── scoring + formato (funciones puras)
```

### Reglas de cableado

1. **La URL manda al cambiar de página.** `RouteSync` es el único que llama a `goto(step)`.
2. **Las acciones mandan dentro de una misma ruta.** `chooseWorkshop`, `chooseBackhaul` y `advanceInPlace` cambian el step sin navegar.
3. **El contador vive en el shell.** Ninguna página tiene timers de costo; por eso no se reinicia al navegar.
4. **Cero `fetch`.** Todo dato viene de `seed.ts` a través del store.
5. **HashRouter.** Evita 404 al recargar rutas en hosting estático.

---

## 4. Flujo del demo (10 estados, 7 páginas)

| # | Ruta | Step | Quién interviene | Acción clave |
|---|---|---|---|---|
| 0 | `/` | `idle` | Integrador | **Provocar falla** → `start()` |
| 1 | `/industria` | `incident` | Industria | Editar `$/h` de parada |
| 2 | `/contratistas` | `workshop` | Contratistas | Ver 3 talleres con score |
| 3 | `/contratistas` | `blocked` | Contratistas | "Tengo la capacidad, no tengo el acero" |
| 4 | `/logistica` | `backhaul` | Logística | Camión vacío CAC→VLN, 40 % libre |
| 5 | `/logistica` | `transit` | Logística | Tarifa ×0.5 y camión animándose |
| 6 | `/cross-dock` | `crossdock` | Bienes Raíces | Recepción, resguardo 6 h, consolidación |
| 7 | `/rrhh` | `install` | RRHH | Técnico certificado, línea reactivada |
| 8 | `/impacto` | `resolved` | Integrador | Contador se congela, $ evitados |
| 9 | `/impacto` | `dispatched` | Integrador | Lote terminado en retorno inverso |

**Controles:** botón **Siguiente →**, tecla `Space` (avanzar), `R` (replay), **Comparar sin plataforma** (overlay de 72 h vs 24 h).

El botón **Siguiente** funciona aunque no se haya tocado ninguna tarjeta: los pasos `blocked`, `transit` y `dispatched` avanzan en el mismo lugar. Las tarjetas solo adelantan el paso y dejan registrada la selección.

---

## 5. Checklist para verificar que las conexiones están activas

Recorre esto en el navegador; si todo pasa, el frontend está cableado correctamente.

- [ ] Al abrir `/` aparece la pantalla de arranque y el contador en **$ 0 · CONTADOR DETENIDO**.
- [ ] **Provocar falla** lleva a `#/industria` y el contador empieza a subir.
- [ ] Cambiar el `$/h` en Industria actualiza el valor mostrado arriba de inmediato.
- [ ] **Siguiente** lleva a `#/contratistas`; el timeline marca "Falla reportada" como completado.
- [ ] **Asignar** un taller muestra el bloqueo sin cambiar de URL.
- [ ] **Siguiente** lleva a `#/logistica`; el score del camión 1 es mayor que el del 2.
- [ ] **Reservar** muestra la tarifa `$ 420` vs `$ 840` y el camión se mueve en el mapa.
- [ ] Navegar a `#/cross-dock` y `#/rrhh` no reinicia el contador.
- [ ] Al llegar a `#/impacto`, el contador se congela y aparecen los 5 tracks encendidos.
- [ ] En `#/impacto`, **Siguiente** avanza a `Lote despachado` y el mapa invierte la ruta. El botón pasa a decir **↺ Reiniciar demo**.
- [ ] `R` vuelve a la pantalla de arranque con todo en cero.
- [ ] `npm run build` termina sin errores de TypeScript.

---

## 6. Solución de problemas rápida

| Síntoma | Causa | Solución |
|---|---|---|
| `'npm' no se reconoce` | Node no instalado o fuera del PATH | Instalar Node 20 LTS y reiniciar la terminal |
| Página en blanco al recargar | Servidor mal configurado | Usar `HashRouter` (ya está) y entrar por `http://localhost:5173/` |
| Contador vuelve a $ 0 al navegar | Se movió `TopBar` dentro de una página | `TopBar` debe seguir en `src/shell/AppShell.tsx` |
| El último paso no avanza | Faltaba `advanceInPlace` | Ya corregido en `useDemo.ts` + `DemoControls.tsx` |
| Badges encendidos antes de empezar | `STEP_INDEX['idle']` se contaba como paso | Ya corregido en `useImpact()` |
| "El backend no responde" | No hay backend implementado | Revisar §1; el demo es local por diseño |

---

## 7. Estructura y dueños

```text
src/
├─ App.tsx / main.tsx / index.css      Integrador
├─ types.ts / routes.ts               Contrato compartido (Dueño 0)
├─ data/seed.ts                       Datos del demo
├─ store/useDemo.ts                   Estado + acciones + selectores
├─ lib/scoring.ts · lib/format.ts     Funciones puras
├─ components/CorridorMap.tsx         Dueño Logística (se monta en el shell)
├─ shell/                             Dueño 0 — nunca se desmonta
└─ pages/                             Una por dueño
   ├─ IdlePage.tsx                    Integrador
   ├─ IndustriaPage.tsx               Industria
   ├─ ContratistasPage.tsx            Contratistas
   ├─ LogisticsPage.tsx               Logística
   ├─ CrossDockPage.tsx               Bienes Raíces
   ├─ RRHHPage.tsx                    RRHH
   └─ ImpactPage.tsx                  Integrador
```

Contrato detallado por función: [`docs/FUNCIONES_FRONTEND.md`](docs/FUNCIONES_FRONTEND.md).

---

## 8. Para conectar un backend después (sin tocar el demo)

Esto **no está implementado** y no es necesario para la hackathon. Cuando exista un proyecto de Supabase real, el cambio se limita a cuatro puntos:

1. Crear `supabase/config.toml` y implementar `supabase/functions/index.ts` (health + endpoints de incidentes).
2. Agregar `@supabase/supabase-js` a `package.json` y `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` en `.env.local`.
3. Crear `src/lib/api.ts` con `getIncident()`.
4. En `src/data/seed.ts`, reemplazar los arreglos por la respuesta de la API con fallback a los datos semilla.

Mientras eso no ocurra, `seed.ts` es la fuente de verdad y no hay llamadas de red que puedan fallar durante la presentación.

---

## 9. Decisiones de diseño relevantes

- **DEMO_SPEED = 240**: 1 segundo real ≈ 4 minutos de parada simulada, para que el contador sea visible en 3 minutos de demo.
- **72 h sin plataforma vs 24 h con plataforma** → 48 h evitadas × `$/h` configurable.
- **Tarifa de retorno = 50 %** de la tarifa de referencia, con tope de recargo por urgencia.
- **Bienes Raíces y RRHH son de solo lectura**: refuerzan el concepto multiactor sin escribir estado.
- **Sin autenticación, pagos ni GPS real**: deliberadamente fuera de alcance para una demo de 20 h.
