# Activo Ve Industrial

quiero saber que tipo de diseño me puedes entregar , la app se llama activo-ve en el cual necesito distintas vistan que se aclopen a la problematica

Un prototipo visual para presentar al jurado — diseña primero el caso unificado y las vistas clave con datos de ejemplo. osea una beta

1. Paleta de Colores
Fondo Principal: Negro azulado muy oscuro (#0F141C). Sirve como base de alto contraste para reducir la fatiga visual y hacer resaltar los elementos luminosos.
Superficies y Tarjetas: Gris carbón oscuro (#1E232E). Utilizado para delimitar contenedores, módulos de métricas y paneles internos sin necesidad de bordes gruesos.
Color de Acento Primario: Verde lima eléctrico (#AEFE2E). Se emplea estratégicamente para llamadas a la acción principales, estados activos en la navegación y elementos destacados.
Texto Principal y Contraste: Blanco puro (#FFFFFF). Usado para cifras clave, títulos y el fondo de la sección invertida inferior.
Texto Secundario e Iconografía: Gris pizarra neutro (#8E9BAE). Ideal para etiquetas descriptivas, fechas, bordes sutiles e iconos inactivos.
Acentos Secundarios (Estados y Gráficos): Verde menta (#31E2A3) y Ámbar (#FFAA00) para barras de progreso y notificaciones menores.

2. Estructura y Diseño UI/UX
Modo Oscuro Híbrido: la mayor parte opera en modo oscuro, y la sección inferior invierte el esquema a fondo blanco (#FFFFFF) para dirigir la atención a lo que requiere acción.
Bento Grid y Contenedores Redondeados: la información va en tarjetas modulares con esquinas muy redondeadas. Los indicadores clave van arriba.
Navegación tipo Píldora: el menú superior y los filtros de estado usan botones completamente redondeados. El estado activo se resalta con verde lima o blanco sólido.
Jerarquía Tipográfica: las cifras van grandes y en blanco, y las etiquetas de contexto con menor opacidad o tamaño para escaneo rápido.
Visualización de Datos: en lugar de gráficos complejos, barras de progreso horizontales y grupos de avatares superpuestos para responsables.
Arquitectura Maestro-Detalle: la lista de la izquierda funciona como selector y actualiza el panel de detalle a la derecha sin recargar la vista.

Cada vista se divide en varias subvistas.

Pero la parte de costos de pérdida no son relevantes, pero sí el nivel de prioridad: severidad o urgencia y el tiempo estipulado que necesita cada orden. Eso debe estar estructurado en un repo que tengo en GitHub, en la carpeta src.

Agrega el siguiente flujo al comprador, es decir, a la planta: un chat primero con el vendedor, chat de consulta. Luego de acordar y tener los detalles del precio o presupuesto (lo hago por X y lo tengo listo en X tiempo), se realiza la factura, así como el P2P de Binance después de acordar el presupuesto. También hay otra variable que mostrará 2 resultados con el nivel de urgencia (express, tiempo, disponibilidad): si hay empresas cercanas que tengan el producto, y empresas que no lo poseen pero que puedan construirlo en un tiempo estimado.

Las vistas son para los conductores, los vendedores (los talleres que tengan el repuesto o maquinaria) y la planta (la empresa).

Estructura aceptada:
- Conductor: publicar espacio libre, rutas de retorno disponibles, seguimiento de entrega. Mapa del corredor Puerto Cabello – Valencia – Caracas.
- Vendedor (taller): órdenes que piden pieza o maquinaria, mis ofertas y disponibilidad, inventario y capacidad.
- Planta (empresa): nueva orden crítica, órdenes activas, detalle de orden, chat con el vendedor y resultados Express / Fabricación.
- Caso unificado compartido por los tres roles, con línea de tiempo: falla, match, recogida, instalación, despacho.
- Menú superior en píldoras con el rol activo en verde lima, tres tarjetas de indicadores arriba en cada vista, y una sección blanca invertida para lo que requiere acción.

Empieza a maquetar las tres vistas y el caso compartido con esta estructura.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/27d9ba69-d628-49a8-a4a3-611b0c498ce2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Conexión con Supabase

La app corre con datos de ejemplo (`src/lib/data.ts`) aunque no haya backend.
Para probar el funcionamiento real (diagnóstico con IA y economía), crea un
`.env` a partir de `.env.example`:

```sh
cp .env.example .env
```

y rellena:

```
VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<tu anon key>
```

Con esas variables definidas, en **Planta → Nueva orden crítica** el botón pasa
a llamar la Edge Function `diagnostico-ia` y muestra el matching real
(taller, flete de retorno y técnico) junto con el impacto económico (incluida la
fórmula de Uber para el costo logístico). Sin ellas, se usa el catálogo de
talleres de ejemplo.

El backend vive en `supabase/` (migraciones + Edge Function). Ver
[`supabase/README.md`](./supabase/README.md) para desplegarlo.

### Desplegar el backend (migraciones + función)

1. **Crear** un proyecto en [Supabase](https://supabase.com) (o usar uno existente).

2. **Migraciones** — en **Dashboard → SQL Editor**, pegar en orden:
   - `supabase/migrations/20261121_init_schema.sql` (tablas, vistas, RPCs y la
     fórmula Uber ya incluida).
   - `supabase/migrations/20261121_seed_demo.sql` (datos de demo).

3. **Edge Function** — instalar la CLI y desplegar:

   ```sh
   npm i -g supabase            # o: npx supabase
   supabase login
   npm run supabase:link -- <PROJECT_REF>   # = supabase link --project-ref <ref>
   npm run functions:deploy                 # = supabase functions deploy diagnostico-ia --no-verify-jwt
   ```

4. **Secreto de Gemini (opcional)** — sin él, el diagnóstico usa el fallback
   heurístico (no necesita internet):

   ```sh
   supabase secrets set GEMINI_API_KEY=tu_clave
   ```

5. **Conectar el front**: pega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en
   `.env` y reinicia `npm run dev`.


