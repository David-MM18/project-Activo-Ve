# activo-ve

Plataforma B2B del corredor **Puerto Cabello – Valencia – Caracas**. Conecta:

- **Planta**: busca repuestos o fabricación, pide presupuesto, paga y sigue el envío.
- **Taller**: responde solicitudes, ofrece precio, plazo e instalación con contratista, y administra inventario.
- **Transportista**: publica rutas de retorno con horario y tarifa por hora; recibe envíos.

Todo se paga y se acuerda dentro de la app. El cobro suma IVA (16 %) a la planta y descuenta
comisión al taller (5 %) y al transportista (10 %). Los porcentajes están en la tabla
`configuracion_plataforma`.

---

## Ejecutar

```sh
npm install
cp .env.example .env        # pega VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev                 # http://localhost:8080
```

Sin `.env` la app abre, pero las vistas muestran que falta la conexión.

### Comprobar la calidad

```sh
npx tsc --noEmit            # tipos
npm run lint                # eslint (0 errores; 15 advertencias conocidas, ver abajo)
npm test                    # 16 pruebas (Vitest): registro y formatos de documentos, rutas de la app
npm run build
```

Advertencias conocidas del lint: 9 de `react-hooks/exhaustive-deps` (efectos que usan un
objeto completo en vez de sus campos) y 6 de `react-refresh/only-export-components` (todas en
`src/components/ui/`, generados por shadcn). No bloquean nada.

---

## Mapa del código

### Interfaz (`src/`)

| Ruta / carpeta | Qué contiene |
|---|---|
| `src/routes/index.tsx` | Portada con el mapa del corredor. Enlaza a `/acceso?rol=...` por tipo de cuenta. |
| `src/routes/planta.tsx` | Panel de la planta (`/planta`). Órdenes, solicitudes, pago, seguimiento, nueva solicitud, perfil. Solo cuentas `comprador`. |
| `src/routes/vendedor.tsx` | Panel del taller (`/vendedor`). Solicitudes con oferta e instalación, inventario, envíos, perfil. Solo `vendedor`. |
| `src/routes/conductor.tsx` | Panel del transportista (`/conductor`). Envíos asignados, publicar ruta, rutas publicadas, perfil. Solo `transportista`. |
| `src/routes/acceso.tsx`, `registro.tsx` | Inicio de sesión y registro (usan `Access`). |
| `src/routes/__root.tsx` | Raíz de TanStack Start: cabecera HTML, React Query y la sesión de entrega en memoria. |
| `src/components/av/Access.tsx` | Formulario de inicio de sesión y de registro por tipo de cuenta. |
| `src/components/av/Sesion.tsx` | `RequiereSesion` (protege las vistas) y `UsuarioActual` (cabecera). |
| `src/components/av/PerfilCuenta.tsx` | Pestaña "Mi perfil" de cada panel: datos de la cuenta y edición de lo propio. |
| `src/components/av/ProviderResults.tsx` | Tarjetas de proveedores de una búsqueda. |
| `src/components/av/ChatModal.tsx` | Conversación de una solicitud. |
| `src/components/av/Tracking.tsx` | Lista de envíos, estado y mapa de cada uno. |
| `src/components/av/EntregaQr.tsx` | Entrega con QR: `QrEntregaConductor` (transportista), `EscanerEntrega` (planta, cámara o código) y `DatosTransportista`. |
| `src/components/av/ShipmentMap.tsx` | Mapa de un envío: origen, destino, ruta por carretera y recorrido simulado. |
| `src/components/av/LocationPicker.tsx` | Selector de punto en el mapa (registro, solicitud, publicación de rutas). |
| `src/components/av/CorridorLeafletMap.tsx` | Mapa del corredor de la portada: ruta entre nodos y ubicación GPS. |
| `src/components/av/ui.tsx` | Piezas visuales: `Shell`, `Card`, `Kpi`, `Pills`, `PageTitle`... |
| `src/components/ui/` | Componentes base generados por shadcn. No se editan a mano. |
| `src/lib/api.ts` | **Única capa de datos** de la interfaz: RPC, consultas y funciones de Gemini. |
| `src/lib/supabase.ts` | Cliente de Supabase y URLs de las Edge Functions, desde `.env`. |
| `src/lib/sesion.ts` | Sesión en el navegador (`perfilId`, `rol`) y `useSesion()`. |
| `src/lib/routing.ts` | Rutas con OSRM (dos servidores, con reintento), dirección con Nominatim y `mismoPunto`. |
| `src/lib/registration.ts` | Reglas de validación del registro, RIF/cédula y tipos de cuenta. |
| `src/lib/demo-accounts.ts` | Las tres cuentas de demostración: correo y contraseña que trae cada tipo en `/acceso`. |
| `src/lib/data.ts` | Datos de demostración heredados (rutas de muestra, prioridades) y el tipo `Provider`. |
| `src/lib/currency.ts`, `utils.ts` | Formato de dinero y clases de estilo. |
| `src/lib/error-*.ts`, `lovable-error-reporting.ts` | Captura de errores de la plantilla de la que viene el proyecto. |
| `src/test/` | Pruebas (Vitest): registro, formatos de documentos y rutas de la app. |
| `src/styles.css` | Tema oscuro, tokens de color y animaciones (respetan reduced-motion). |
| `public/logo.svg`, `public/favicon.ico` | Logo provisional "AV" (favicon y encabezado). Sustituir por el logo definitivo cuando exista. |

### Backend (`supabase/`)

| Archivo | Qué hace |
|---|---|
| `migrations/20261121_init_schema.sql` | Tablas base, vistas `v_ordenes_operativas` y `v_resumen_operacion`, RPC de matching. |
| `migrations/20261121_seed_demo.sql` | Datos de demostración originales y `reset_demo_data()`. |
| `migrations/20261122_economics_ciclo.sql` | Costo logístico (tarifa base + tarifa por hora). |
| `migrations/20261123_marketplace_workflow.sql` | Plantas, inventario, solicitudes, chat, notificaciones y envíos con ruta. |
| `migrations/20261124_busqueda_relevante.sql` | Distancia y primera búsqueda por relevancia. Reemplazada por la de 20261127. |
| `migrations/20261125_cuentas_y_filtros.sql` | Cuentas (`perfiles`, contraseña cifrada), `registrar_perfil`, `iniciar_sesion`, filtros. |
| `migrations/20261126_perfiles_cobros.sql` | Perfil de taller, `publicar_ruta_transportista`, cobros con IVA y comisión, `pagar_cobro`. |
| `migrations/20261127_solo_coincidencias.sql` | La búsqueda devuelve solo coincidencias reales (palabra completa, sin acentos). |
| `migrations/20261128_inventario_categoria.sql` | Categoría y unidades del inventario (piezas, metros, pulgadas, kilos). |
| `migrations/20261129_documento_por_tipo.sql` | Cédula V/E para transportistas y RIF J/G para empresas. |
| `migrations/20261130_perfil_instalacion.sql` | `obtener_perfil`, `actualizar_perfil`, instalación con contratista (`elegir_instalacion`) y recargo. |
| `migrations/20261135_instalacion_solo_recargo.sql` | La instalación se cobra solo con el recargo (15 % del producto); el contratista no lleva precio. |
| `migrations/20261131_pago_antes_envio.sql` | `preparar_pago`; el envío exige cobro pagado; la instalación queda fija al crear el cobro. |
| `migrations/20261132_chat_en_vivo.sql` | Publica `mensajes_chat` en Realtime para que el chat se actualice sin recargar. |
| `migrations/20261133_entrega_qr.sql` | Entrega con QR: `generar_codigo_entrega`, `confirmar_entrega`, `info_transportista_envio`. Tabla `codigos_entrega` sin acceso por REST. |
| `migrations/20261134_costos_favoritos_chat.sql` | Cobro con costo de envío y recargo solo sobre el producto; `proveedores_favoritos` y `guardar_favorito`; el último mensaje actualiza la solicitud. |
| `functions/buscar-proveedores/` | Edge Function: Gemini propone criterios y elige la mejor opción; la base filtra. |
| `functions/diagnostico-ia/` | Edge Function heredada de diagnóstico. **La interfaz ya no la llama.** Candidata a retirar. |
| `scripts/limpiar_datos.sql` | Borra cuentas y datos de las vistas. Conserva el esquema y `configuracion_plataforma`. |
| `scripts/datos_simulados.sql` | Tres cuentas y una orden que las relaciona (idempotente). |
| `scripts/reset_demo.sql`, `smoke_test.sql` | Demo original y prueba de humo con `ROLLBACK`. |
| `config.toml` | Nombre del proyecto y configuración de funciones. |

Orden de las migraciones en un proyecto nuevo: `20261121_init_schema`, `20261121_seed_demo`,
`20261122_economics_ciclo`, `20261123_marketplace_workflow`, `20261124_busqueda_relevante`,
`20261125_cuentas_y_filtros`, `20261126_perfiles_cobros`, `20261127_solo_coincidencias`,
`20261128_inventario_categoria`, `20261129_documento_por_tipo`, `20261130_perfil_instalacion`,
`20261131_pago_antes_envio`, `20261132_chat_en_vivo`, `20261133_entrega_qr`,
`20261134_costos_favoritos_chat`, `20261135_instalacion_solo_recargo`.

---

## Flujos principales

### 1. Cuentas
1. El usuario abre `/acceso?rol=...` o `/registro` (`Access.tsx`).
2. `registrar_perfil` genera el UUID, cifra la contraseña (bcrypt con pgcrypto) y crea la ficha:
   `plantas` (comprador), `talleres` (vendedor) o solo el perfil con su vehículo (transportista).
   Formatos del registro (`registration.ts` y `Access.tsx`):
   - RIF: letra J o G fija, 8 dígitos, guion y dígito verificador (`J-12345678-9`).
   - Cédula (transportista): letra V o E fija, de 6 a 8 dígitos (`V-12345678`).
   - WhatsApp: prefijo `+58` fijo y 10 dígitos. Telegram: `@usuario` de 4 a 31 caracteres.
   - Número de licencia: solo dígitos, de 6 a 10.
3. `iniciar_sesion` compara el hash. La sesión guardada en el navegador (`sesion.ts`) decide
   qué panel se abre (`RequiereSesion`).

### 2. Búsqueda y presupuesto (planta)
1. La planta describe la falla y marca el punto de entrega en el mapa (`NuevaSolicitud`).
2. `buscarProveedoresIA` llama a `buscar-proveedores`: Gemini propone criterios (palabras, tipo,
   precio, distancia, orden), `buscar_proveedores` los aplica y calcula la relevancia, y Gemini
   elige la mejor opción. Si nada coincide, la interfaz lo dice; no muestra resultados sin relación.
3. `crearSolicitudPresupuesto` crea la orden, la solicitud, el primer mensaje y el aviso al taller.
   El chat (`ChatModal`) se actualiza en vivo: se suscribe a los INSERT de `mensajes_chat` con
   Supabase Realtime, y para eso la tabla debe estar en la publicación `supabase_realtime`.
4. El taller responde con precio y plazo (`responderPresupuesto`) y ve lo que recibe después de
   la comisión. Puede ofrecer **instalación con un contratista** (nombre y especialidad). No lleva precio:
   el cargo es el recargo de la plataforma.
5. La planta decide si incluye la instalación (`elegir_instalacion`). Ya no se puede cambiar
   cuando existe el cobro.

### 3. Pago y envío (el pago va antes)
1. Con el presupuesto recibido, la planta pulsa **Pagar … para habilitar el envío**.
   `prepararPago` crea el cobro con el total y `pagarCobro` lo marca como pagado. El total es:
   - **Producto** (precio ofertado).
   - **Instalación con contratista**: sin precio propio. Si la planta la incluye, se cobra el
     **recargo de la plataforma**: 15 % del precio del producto.
   - **Costo de envío**: tarifa base + tarifa por hora × (ida + vuelta) de la ruta más cercana al taller.
   - **IVA** 16 % sobre el subtotal.
2. Solo con el cobro pagado se habilita **Aceptar e iniciar envío**. Antes, el botón dice
   "Paga primero para iniciar el envío".
3. `aceptarPresupuestoYCrearEnvio` calcula la ruta por carretera (OSRM) y crea el envío con el
   transporte que se eligió al pagar (el del cobro). Si el cobro no tiene transporte, usa
   `elegirTransporte`.
4. En la base:
   - `exigir_pago_antes_de_envio` rechaza cualquier envío cuya solicitud no tenga cobro pagado.
   - `calcular_cobro_envio` asocia el cobro al envío y calcula la ganancia del transportista.
5. El pago es simulado: queda registrado, pero no hay pasarela real (ver "Pendiente").
6. El taller ve el mismo desglose en su tarjeta de solicitud (`DesgloseCostos`): producto,
   instalación, recargo, costo de envío, subtotal, IVA, total, y lo que recibe después de su comisión.
   Antes de pagar, el envío se muestra como "se calcula cuando la planta paga".

### 3b. Chat, no leídos y favoritos
- El botón **Abrir conversación** muestra cuántos mensajes nuevos llegaron del otro lado. Se
  actualiza en vivo y se pone en cero al abrir el chat (`lib/chat-leidos.ts`, guardado en el navegador).
- Cada mensaje nuevo sube la solicitud arriba de la lista (trigger que actualiza `updated_at`).
- Después de un pedido aceptado, la planta guarda al taller como **favorito** (`guardar_favorito`:
  solo si ya hay un pedido aceptado con él). Los favoritos están en la pestaña **Favoritos**.

### 4. Ruta del transportista
1. `publicarRutaTransportista` llama a la RPC con el perfil, el horario, origen, destino y tarifa
   por hora. El servidor toma la capacidad del vehículo del perfil; la interfaz no la muestra.
2. La tarifa de retorno se calcula en el servidor: `tarifa base + tarifa por hora × (ida + retorno)`.
   El transportista ve solo su ganancia por viaje (90 % de la tarifa).

### 5. Entrega con QR
1. Cuando el envío está **en camino**, el transportista pulsa **Mostrar QR de entrega**
   (`generar_codigo_entrega`). La base guarda solo la huella SHA-256 del código de 8 caracteres.
2. Cada código nuevo reemplaza al anterior. El QR dice `AVE-ENTREGA|<envio>|<código>`.
3. La planta, en **Seguimiento**, escanea el QR con la cámara (`jsQR`) o escribe el código.
   `confirmar_entrega` valida el código y pasa el envío a **entregado** con la fecha.
4. Un código de otro envío o incorrecto se rechaza con un mensaje; el envío no cambia.
5. La planta ve al **transportista asignado** (nombre, teléfono, vehículo, placa y carrocería)
   con `info_transportista_envio`. La capacidad de carga no se devuelve.

### 6. Mapas y rutas
- **Mapas**: Leaflet con tiles de OpenStreetMap.
- **Rutas**: OSRM (`routing.ts`). Usa `router.project-osrm.org` y, si limita o no responde,
  `routing.openstreetmap.de`, con un reintento.
- **Dirección** desde un punto del mapa: Nominatim. Si no responde, se muestra la coordenada.
- **Sin líneas rectas**: un envío guardado con solo origen y destino (datos antiguos) no se dibuja
  como ruta. `ShipmentMap` calcula la ruta por carretera en ese momento; si OSRM no responde,
  lo indica y ofrece reintentar.
- **Mismo origen y destino**: se rechaza con un mensaje, en la publicación, en la solicitud y en
  el mapa del corredor.
- **Selector de punto**: el error de calles solo aparece si no carga ninguna casilla en 8 segundos.
- **GPS**: el botón "Mi ubicación" del mapa de la portada usa la geolocalización del navegador.

### 7. Perfil
Cada panel tiene la pestaña **Mi perfil** (`PerfilCuenta.tsx`). `obtener_perfil` devuelve los datos
de la cuenta sin la contraseña; `actualizar_perfil` guarda solo los campos propios de cada rol:
teléfono; procesos, materiales y tarifa para el taller (se sincronizan con su ficha); vehículo,
carga máxima y zona para el transportista.

---

## Datos de demostración

Hay **tres cuentas** y **una sola orden** que las relaciona. Para empezar desde cero:

```sh
supabase db query --file supabase/scripts/limpiar_datos.sql --remote --yes     # borra las vistas
supabase db query --file supabase/scripts/datos_simulados.sql --remote --yes   # carga la demo
```

La orden: la planta pide acero a taller1 con instalación de un contratista; la planta paga
($1.006,30 con IVA y envío), transporte1 lo lleva y el envío queda en camino con el QR de entrega.
El taller tiene dos mensajes sin leer de la planta, y la planta tiene dos del taller. Idempotente:

```sh
supabase db query --file supabase/scripts/datos_simulados.sql --remote --yes
```

**Contraseña de las tres cuentas: `demo1234`**

| Vista | Correo | Qué encuentras |
|---|---|---|
| Comprador (planta) | `planta1@demo.com` | Alimentos del Centro. Pagó el acero, va en camino y puede guardar al taller como favorito. |
| Vendedor (taller) | `taller1@demo.com` | Metalmecánica Castillito. Ve el desglose de costos y el envío asignado. |
| Transportista | `transporte1@demo.com` | Juan Pérez. Ruta publicada y el envío en camino. Genera el QR de entrega. |

Las tres cuentas tienen correos distintos y datos propios (RIF o cédula, empresa, vehículo).

En `/acceso`, cada tipo de cuenta (Comprador, Vendedor, Conductor) trae escrito su correo y su
contraseña, y al cambiar de tipo el correo cambia con él. En cada vista protegida, el botón
**Acceso directo de demostración** entra con la cuenta de ese tipo. Ambos usan `src/lib/demo-accounts.ts`.

---

## Configuración

| Variable | Dónde | Uso |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `.env` (no se sube) | Conexión del navegador. Solo claves públicas. |
| `VITE_SUPABASE_FUNCTION_URL` | `.env` (opcional) | URL de las Edge Functions si no es la estándar. |
| `GEMINI_API_KEY` | Secreto de Supabase (`supabase secrets set`) | Gemini en `buscar-proveedores`. |
| `GEMINI_MODEL` | Secreto (opcional) | Por defecto `gemini-3.1-flash-lite`. |
| `iva_pct`, `comision_proveedor_pct`, `comision_transportista_pct`, `recargo_instalacion_pct` | Tabla `configuracion_plataforma` | IVA, comisiones y recargo de instalación. Cambian sin tocar código. |

---

## Despliegue

```sh
supabase login --token <token>            # o: supabase login
supabase link --project-ref <PROJECT_REF>
supabase db query --file supabase/migrations/<archivo>.sql --remote --yes   # migraciones nuevas
supabase functions deploy buscar-proveedores --no-verify-jwt --yes
supabase secrets set GEMINI_API_KEY=... --yes
```

---

## Seguridad del prototipo (importante)

- Las tablas de negocio tienen RLS abierto (`hackathon_acceso_total`) para el prototipo.
- `perfiles` no se puede leer desde el navegador: solo `registrar_perfil` e `iniciar_sesion` la
  tocan. El hash nunca sale de la base.
- La sesión es un registro en el navegador, no un token firmado. Antes de producción: migrar a
  Supabase Auth, cerrar el RLS por usuario y no exponer la capacidad de la flota.

---

## Pendiente

- **Pasarela real de pago.** El cobro se registra, no se cobra con tarjeta ni con Binance.
- **Escáner de cámara sin probar en un teléfono real.** La prueba automática usó el código escrito;
  el reconocimiento del QR con la cámara hay que probarlo en el teléfono de la planta.
- **Datos del transportista en la vista de la planta.** Se muestran nombre, teléfono, vehículo y
  placa por la entrega. Antes el requisito era no mostrarlos; confirmar que es el comportamiento deseado.
- **Edge Function `diagnostico-ia`.** La interfaz ya no la llama. Retirarla o documentarla como
  servicio aparte.
- **Notificaciones.** Hoy el aviso queda dentro de la app. El formulario de registro todavía
  ofrece Telegram como canal preferido; debería quitarse o conectarse de verdad.
- **Datos de `src/lib/data.ts`.** Rutas y prioridades de muestra que algunas vistas aún usan.
- **Contratista.** Se registra como texto dentro de la oferta; no tiene cuenta propia.
- **Calidad de Gemini.** Falta medir la búsqueda con más casos reales.
- **Advertencias de lint.** Las 10 de dependencias de efectos se pueden resolver una por una.
- **Accesos de demostración.** Quitar `src/lib/demo-accounts.ts`, la precarga de `Access.tsx` y el
  botón de `Sesion.tsx` antes de usar cuentas reales.
- **Recargo del 15 %.** Es el único cargo por la instalación con contratista: 15 % del precio del
  producto. El taller no pone precio al contratista. Se ajusta en `configuracion_plataforma`
  (`recargo_instalacion_pct`).
- **Costo de envío antes de pagar.** Se estima con la ruta más cercana al taller; el envío
  final usa el mismo transporte, pero la ruta por carretera se calcula al aceptar.
