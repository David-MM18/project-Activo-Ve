/**
 * Ruta /acceso: inicio de sesión de compradores, vendedores y transportistas.
 * La pantalla la dibuja `Access`; el tipo de cuenta llega en ?rol=...
 */
import { createFileRoute } from "@tanstack/react-router";
import { Access } from "@/components/av/Access";

export const Route = createFileRoute("/acceso")({
  head: () => ({
    meta: [
      { title: "Acceder · activo-ve" },
      {
        name: "description",
        content: "Acceso de ejemplo para compradores, vendedores y conductores de activo-ve.",
      },
      { property: "og:title", content: "Acceder · activo-ve" },
      {
        property: "og:description",
        content: "Acceso de ejemplo para compradores, vendedores y conductores de activo-ve.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <Access mode="login" />,
});
