# Backend Supabase — Activo VE

Backend del corredor industrial **Puerto Cabello – Valencia – Caracas** para el
hackathon. Conecta una orden crítica de planta con taller, flete de retorno,
galpón pulmón y técnico certificado, y calcula el impacto económico.

## Archivos

```text
supabase/
├── migrations/
│   ├── 20261121_init_schema.sql   # Tablas, índices, RLS, vistas y RPC
│   ├── 20261121_seed_demo.sql     # Semilla + reset reproducible
│   └── 20261123_marketplace_workflow.sql # Inventario, chat, solicitudes y envíos
├── functions/
│   └── diagnostico-ia/
│       ├── index.ts               # Bootstrap HTTP y manejo de errores
│       ├── config.ts              # Lectura centralizada del entorno
│       ├── types.ts               # Contratos de dominio
│       ├── deno.json              # Import map + tareas
│       ├── deno.lock              # Versiones reproducibles
│       ├── ai/
│       │   ├── index.ts           # Barrel del modulo IA
│       │   ├── gemini.ts          # Cliente HTTP de Gemini
│       │   ├── prompt.ts          # Prompt y response schema
│       │   └── diagnosis.ts       # Normalización del diagnóstico
│       ├── core/
│       │   ├── index.ts           # Barrel del dominio
│       │   ├── matching.ts        # Scoring, sugerencia y selección
│       │   └── economics.ts       # Cálculo de ahorro e impacto
│       ├── data/
│       │   ├── index.ts           # Barrel de persistencia
│       │   ├── client.ts          # Cliente Supabase service_role
│       │   ├── candidates.ts      # Consulta de recursos disponibles
│       │   └── orders.ts          # Lectura y persistencia de órdenes
│       ├── services/
│       │   ├── index.ts           # Barrel de servicios
│       │   └── diagnostico-service.ts # Orquestación del caso de uso
│       ├── shared/
│       │   ├── index.ts           # Barrel de utilidades
│       │   ├── http.ts            # CORS, JSON y HttpError
│       │   ├── text.ts            # Normalización y similitud
│       │   ├── numbers.ts         # Números y redondeo
│       │   └── async.ts           # Fetch con timeout
│       └── tests/
│           ├── fixtures.ts        # Datos del caso demo
│           ├── matching_test.ts
│           ├── economics_test.ts
│           └── diagnosis_test.ts
├── scripts/
│   ├── reset_demo.sql             # Reset antes del pitch
│   └── smoke_test.sql             # Prueba transaccional con ROLLBACK
├── DEPLOYMENT_CHECKLIST.md
└── README.md
```

### Responsabilidades

| Capa        | Responsabilidad                   | No debe conocer        |
| ----------- | --------------------------------- | ---------------------- |
| `index.ts`  | HTTP, auth del demo y composición | Reglas de matching     |
| `services/` | Orquestar el caso de uso          | Detalles de HTTP o SQL |
| `core/`     | Matching y economía               | Supabase o Gemini      |
| `ai/`       | Prompt, Gemini y normalización    | Persistencia           |
| `data/`     | Consultas y RPC                   | Reglas de negocio      |
| `shared/`   | Utilidades transversales          | Dominio                |

Los barrels (`index.ts` por carpeta) concentran las exportaciones públicas y
evitan imports profundos entre módulos. La regla de dependencia es:
`index -> services -> core/ai/data -> shared/types`.

## Flujo del producto

1. La planta crea una orden en `ordenes_criticas`.
2. `diagnostico-ia` lee la orden y los recursos disponibles.
3. La IA diagnostica la falla y elige candidatos **solo por ID**.
4. El backend valida la selección contra la base (la IA no puede inventar IDs).
5. La RPC `asignar_matching_orden` guarda el resultado y reserva:
   - taller → `disponible = false`
   - flete → `estado = 'reservado'`
   - galpón → `disponible = false`
   - técnico → `disponible = false`
6. El tablero consulta `v_ordenes_operativas` y `v_resumen_operacion`.
7. `completar_orden_critica` cierra la orden y libera taller, galpón y técnico.

## 1. Despliegue de base de datos

### Opción A — SQL Editor (la más rápida para el hackathon)

Ejecutar en orden:

1. `migrations/20261121_init_schema.sql`
2. `migrations/20261121_seed_demo.sql`
3. `migrations/20261123_marketplace_workflow.sql`

Cada archivo se pega completo. El segundo crea la función
`reset_demo_data()` y carga los datos iniciales.

### Opción B — Supabase CLI

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
```

## 2. Secrets de la Edge Function

En **Project Settings → Edge Functions → Secrets**, configurar:

| Secret           | Obligatorio | Descripción                                              |
| ---------------- | ----------- | -------------------------------------------------------- |
| `GEMINI_API_KEY` | Sí          | API key de Google AI Studio.                             |
| `GEMINI_MODEL`   | No          | Default: `gemini-3.1-flash-lite`.                        |
| `DEMO_API_TOKEN` | No          | Si se define, exige header `x-demo-token`.               |
| `ALLOWED_ORIGIN` | No          | Default `*`; en producción usar el dominio del frontend. |
| `IA_TIMEOUT_MS`  | No          | Default `18000`.                                         |

`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta Supabase
automáticamente. **No** hay que copiarlos al frontend.

Con CLI:

```bash
supabase secrets set GEMINI_API_KEY=tu_api_key
# opcional
supabase secrets set ALLOWED_ORIGIN=https://tu-frontend.vercel.app
```

## 3. Despliegue de la Edge Function

```bash
supabase functions deploy diagnostico-ia --no-verify-jwt
```

`--no-verify-jwt` permite invocar la función con la `anon key` durante el demo.
Si se configura `DEMO_API_TOKEN`, el frontend debe enviar también
`x-demo-token`. Para producción, volver a exigir JWT y usar políticas RLS por
usuario.

La función es **multimódulo**, por lo que se despliega con CLI para incluir
todas las carpetas. Si se crea desde el Dashboard, hay que replicar la misma
estructura; pegar solo `index.ts` no funciona.

El `deno.json` de la función define el import map de `@supabase/supabase-js` y
las tareas de verificación.

## 4. API

### Health

```bash
curl -s "https://<PROJECT_REF>.supabase.co/functions/v1/diagnostico-ia" \
  -H "Authorization: Bearer <ANON_KEY>"
```

### Diagnóstico del caso principal

```bash
curl -s -X POST \
  "https://<PROJECT_REF>.supabase.co/functions/v1/diagnostico-ia" \
  -H "Authorization: Bearer <ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"orden_id":"e0000000-0000-4000-8000-000000000001"}'
```

También acepta:

```json
{ "codigo_orden": "ORD-VAL-001" }
```

o un análisis sin persistir:

```json
{
  "descripcion_falla": "Falla del reductor principal de la línea de empaque; se requiere un eje nuevo y acero desde Caracas.",
  "planta_nombre": "Planta demo",
  "ubicacion_planta": "Zona Industrial de Valencia",
  "costo_parada_hora_usd": 1500,
  "horas_parada_evitadas": 18,
  "persistir": false
}
```

Respuesta resumida:

```json
{
  "ok": true,
  "codigo_orden": "ORD-VAL-001",
  "persistida": true,
  "estado_orden": "en_proceso",
  "origen": "gemini",
  "recomendacion": {
    "diagnostico": {
      "severidad": "critica",
      "requiere_tecnico_planta": true,
      "taller_id": "...",
      "flete_id": "...",
      "tecnico_id": "..."
    },
    "matching": {
      "taller": { "nombre": "Metalmecánica Carabobo C.A." },
      "flete": { "codigo_unidad": "ARC-402", "ruta_corredor": "Caracas -> Valencia (ARC)" },
      "tecnico": { "nombre": "Carlos Mendoza" }
    },
    "economia": {
      "valor_parada_evitada_usd": 72000,
      "costo_parada_ciclo_usd": 34500,
      "costo_logistica_usd": 550,
      "costo_fabricacion_usd": 950,
      "impacto_neto_usd": 36000
    }
  }
}
```

### Completar la orden

Desde el frontend se puede llamar la RPC con la sesión/service role, o crear
una Edge Function administrativa que la invoque:

```sql
SELECT public.completar_orden_critica(
  'e0000000-0000-4000-8000-000000000001'
);
```

La función está revocada de `PUBLIC`; solo `service_role` puede ejecutarla.

## 5. Reset del demo

En el SQL Editor, ejecutar `scripts/reset_demo.sql`. El núcleo es:

```sql
SELECT public.reset_demo_data();
```

El reset elimina órdenes y recursos, y recarga los datos con UUID estables.
También vuelve a dejar disponible el taller, los fletes en ruta y los técnicos.
Se puede ejecutar tantas veces como sea necesario antes de cada ensayo.

Orden estable del caso principal:

```text
e0000000-0000-4000-8000-000000000001  →  ORD-VAL-001
```

## 6. Smoke test

Ejecutar `scripts/smoke_test.sql` en el SQL Editor. Hace lo siguiente dentro de
una transacción:

1. Resetea datos.
2. Asigna el matching del caso principal.
3. Verifica orden `en_proceso`, flete `reservado` y recursos bloqueados.
4. Completa la orden y verifica la liberación de recursos.
5. Ejecuta `ROLLBACK`, por lo que **no modifica el demo**.

## 7. Modelo de datos

| Tabla                    | Track                          | Uso                                                                    |
| ------------------------ | ------------------------------ | ---------------------------------------------------------------------- |
| `talleres`               | Industria + Contratistas       | Capacidad metalmecánica, materiales y tiempos.                         |
| `fletes_retorno`         | Logística / transporte         | Espacio libre, ruta, ETA y tarifas. Se relaciona con órdenes y envíos. |
| `plantas`                | Planta compradora              | Dirección, coordenadas y contacto de la planta.                        |
| `inventario_talleres`    | Vendedor                       | Stock sembrado por taller, producto, cantidad y precio.                |
| `solicitudes_cotizacion` | Planta ↔ vendedor              | Solicitud persistida y estado del presupuesto.                         |
| `mensajes_chat`          | Planta ↔ vendedor              | Mensajes persistidos por solicitud.                                    |
| `envios`                 | Planta ↔ vendedor ↔ transporte | Ruta OSRM, coordenadas y simulación del envío.                         |
| `galpones_pulmon`        | Bienes Raíces                  | Cross-docking, consolidación y resguardo.                              |
| `tecnicos_certificados`  | RRHH / Capacitación            | Disponibilidad y certificaciones.                                      |
| `ordenes_criticas`       | Operación unificada            | Orden, diagnóstico IA y matching.                                      |

Vistas:

- `v_ordenes_operativas`: orden enriquecida con nombres, ruta y ahorro.
- `v_resumen_operacion`: KPIs agregados para el tablero.

## 8. Cálculo económico

```text
valor_parada_evitada = costo_parada_hora * horas_parada_evitadas
costo_parada_ciclo   = costo_parada_hora * (eta_ida + fabricacion + eta_retorno)
costo_logistica      = tarifa_base + tarifa_hora * (eta_ida + eta_retorno)   # formula Uber
impacto_neto         = valor_parada_evitada - costo_parada_ciclo - costo_logistica - tarifa_taller
```

Para `ORD-VAL-001` con los datos semilla (costo de parada 1.500 USD/h, 48 h
base, ciclo 2,5 + 18 + 2,5 h y flete ARC-402 con base 50 USD + 100 USD/h):

```text
72.000 - 34.500 - 550 - 950 = 36.000 USD
```

El costo logístico usa la fórmula de Uber (`tarifa_base + tarifa_hora × tiempo
de ida y retorno`) y se descuenta del impacto como un costo real, en lugar de
sumar un ahorro plano de flete. Es una estimación de impacto operativo, no una
facturación confirmada.

## 9. Fallback sin Gemini

La función usa Gemini como único proveedor de IA. Si no hay key, hay timeout o
Gemini falla:

- El endpoint responde igual con `"origen": "heuristica"`.
- El matching se calcula por especialidad, material, ruta, espacio, ETA y
  costo.
- El diagnóstico usa una plantilla técnica basada en la descripción.
- Los IDs que devuelve Gemini se validan contra los candidatos reales antes de
  persistir.

Esto permite ensayar el pitch sin depender de internet o cuota de IA.

## 10. Pruebas y verificación

```bash
cd supabase/functions/diagnostico-ia
deno fmt --check .
deno lint .
deno task check
deno task test
```

Las pruebas cubren:

- Caso base del demo sin IA.
- Descarte de IDs inventados por Gemini.
- Selección válida devuelta por Gemini.
- Cross-docking heurístico.
- Omisión de técnico y galpón.
- Cálculo económico del caso principal.
- Normalización del diagnóstico.

## 11. Seguridad del hackathon

Las tablas tienen RLS habilitado con una política abierta `FOR ALL` para
`anon` y `authenticated`. Es intencional para las 20 horas del evento, **no
para producción**. Antes de publicar:

1. Reemplazar la política abierta por políticas por usuario/organización.
2. Exigir JWT en la Edge Function.
3. Mantener `service_role` únicamente en el servidor.
4. Restringir CORS al dominio real.
5. Revisar los advisors de Supabase (RLS y `security definer`).
