# Backend (Supabase)

Este directorio contiene todo lo que vive en la base y en las Edge Functions.
La documentación completa del proyecto está en el [README de la raíz](../README.md).

## Qué hay aquí

- `migrations/` — esquema y funciones SQL, en orden (la lista está en el README raíz).
  Cada archivo tiene un encabezado que explica su propósito y dependencias.
- `functions/buscar-proveedores/` — búsqueda con criterios propuestos por Gemini.
- `functions/diagnostico-ia/` — diagnóstico heredado. La interfaz ya no la llama.
- `scripts/` — `datos_simulados.sql` (cuentas y datos de demostración, contraseña `demo1234`),
  `reset_demo.sql` (datos de la demo original) y `smoke_test.sql` (prueba con ROLLBACK).
- `config.toml` — proyecto y configuración de funciones.

## Comandos útiles

```sh
supabase link --project-ref <PROJECT_REF>
supabase db query --file migrations/20261131_pago_antes_envio.sql --remote --yes
supabase functions deploy buscar-proveedores --no-verify-jwt --yes
supabase secrets set GEMINI_API_KEY=... --yes
```

## Reglas que no conviene romper

- Las funciones que tocan contraseñas (`registrar_perfil`, `iniciar_sesion`) usan
  `SECURITY DEFINER` y `pgcrypto`. No expongas la tabla `perfiles` por REST.
- Un envío exige un cobro pagado para su solicitud (`exigir_pago_antes_de_envio`). El cobro
  se crea con `preparar_pago` antes del envío; no lo crees a mano.
- `calcular_cobro_envio` se dispara al insertar en `envios`: asocia el cobro y calcula la
  ganancia del transportista. Cambia los porcentajes en `configuracion_plataforma`, no en el código.
- Con el cobro creado, la instalación de una oferta ya no se puede cambiar (`elegir_instalacion`).
- La capacidad del vehículo se guarda en `perfiles.datos.carga_maxima_kg` y la lee
  `publicar_ruta_transportista`. Nunca se pide desde la interfaz.
- `aceptar_presupuesto_y_crear_envio` exige una ruta como arreglo de puntos `[lat, lng]`.
  La interfaz la obtiene de OSRM; una ruta vacía `[]` es válida y la interfaz la calcula al abrir el envío.
