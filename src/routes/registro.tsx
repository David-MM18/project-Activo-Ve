/**
 * Ruta /registro: alta de cuenta. Usa `Access` en modo registro.
 */
import { createFileRoute } from "@tanstack/react-router";
import { Access } from "@/components/av/Access";

export const Route = createFileRoute("/registro")({
  head: () => ({
    meta: [
      { title: "Crear cuenta · activo-ve" },
      {
        name: "description",
        content:
          "Registro de empresas, talleres y conductores con ubicaciones y datos de transporte en la beta de activo-ve.",
      },
      { property: "og:title", content: "Crear cuenta · activo-ve" },
      {
        property: "og:description",
        content:
          "Registro de empresas, talleres y conductores con ubicaciones y datos de transporte en la beta de activo-ve.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <Access mode="register" />,
});
