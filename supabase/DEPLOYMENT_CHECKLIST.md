# Checklist de despliegue — Activo VE Backend

## Antes de tocar Supabase

- [ ] Proyecto Supabase creado en plan gratuito.
- [ ] `Project URL` y `anon public key` copiados al `.env` del frontend.
- [ ] API key de Gemini disponible.
- [ ] `supabase/migrations/20261121_init_schema.sql` revisado.
- [ ] `supabase/migrations/20261121_seed_demo.sql` revisado.

## Base de datos

- [ ] Ejecutar `20261121_init_schema.sql` completo en el SQL Editor.
- [ ] Ejecutar `20261121_seed_demo.sql` completo.
- [ ] Confirmar 5 tablas: `talleres`, `fletes_retorno`, `galpones_pulmon`,
      `tecnicos_certificados`, `ordenes_criticas`.
- [ ] Confirmar 3 talleres, 4 fletes, 2 galpones, 2 técnicos y 1 orden.
- [ ] Confirmar que `ORD-VAL-001` existe y está `abierta`.
- [ ] Confirmar `SELECT * FROM public.v_resumen_operacion;`.

## Edge Function

- [ ] Crear secret `GEMINI_API_KEY`.
- [ ] Opcional: definir `GEMINI_MODEL`.
- [ ] Confirmar que **no** se expone la service role key en el frontend.
- [ ] Ejecutar pruebas locales:

```bash
cd supabase/functions/diagnostico-ia
deno fmt --check .
deno lint .
deno task check
deno task test
```

- [ ] Desplegar con CLI para incluir todos los módulos:

```bash
supabase functions deploy diagnostico-ia --no-verify-jwt
```

- [ ] Opcional: definir `ALLOWED_ORIGIN` con el dominio del frontend.
- [ ] Opcional: definir `DEMO_API_TOKEN` y enviar `x-demo-token` desde el frontend.
- [ ] Verificar `GET /functions/v1/diagnostico-ia` responde `ok: true`.
- [ ] Confirmar que el health muestra `"proveedor_ia": "gemini"` y `gemini_configurado`.

## Prueba funcional

- [ ] Ejecutar `scripts/reset_demo.sql`.
- [ ] Ejecutar `scripts/smoke_test.sql`; debe terminar sin excepción y hacer `ROLLBACK`.
- [ ] Invocar el endpoint con `ORD-VAL-001`.
- [ ] Confirmar `origen: "gemini"` o `"heuristica"`.
- [ ] Confirmar que la orden queda `en_proceso`.
- [ ] Confirmar que `ARC-402` queda `reservado`.
- [ ] Confirmar que Metalmecánica Carabobo queda `disponible = false`.
- [ ] Confirmar que Carlos Mendoza queda `disponible = false`.
- [ ] Confirmar que `diagnostico_ia` contiene diagnóstico, matching y economía.
- [ ] Consultar `v_ordenes_operativas` y validar `impacto_neto_usd = 36000`.

## Antes del pitch

- [ ] Ejecutar `SELECT public.reset_demo_data();`.
- [ ] Confirmar orden `ORD-VAL-001` en estado `abierta`.
- [ ] Confirmar los 4 fletes en `en_ruta`.
- [ ] Confirmar taller y técnicos disponibles.
- [ ] Tener abierta la pestaña de la Edge Function y la tabla de órdenes.
- [ ] Probar una vez el fallback sin IA (`origen: "heuristica"`).
- [ ] Tener listo el reset para repetir el demo si algo falla.

## Riesgos conocidos del hackathon

- [ ] RLS abierto es temporal y debe cambiarse antes de producción.
- [ ] `service_role` solo vive en Edge Function/SQL Editor, nunca en el navegador.
- [ ] La reserva de recursos es de un solo uso; resetear antes de repetir el demo.
- [ ] El cálculo de ahorro es una estimación, no un ahorro contable auditado.
- [ ] Si Gemini devuelve un ID fuera de la lista, el backend lo descarta y usa el
      candidato heurístico.
