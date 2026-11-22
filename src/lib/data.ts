export type Priority = "critica" | "alta" | "media";
export const priorityLabel: Record<Priority, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Media",
};

export const routes = [
  {
    id: "R-118",
    driver: "Carlos Mendoza",
    from: "Caracas",
    to: "Valencia",
    space: 40,
    departs: "Hoy 08:30",
    rate: "50% tarifa",
    status: "Asignado a OC-2041",
  },
  {
    id: "R-121",
    driver: "Yorman Díaz",
    from: "Puerto Cabello",
    to: "Valencia",
    space: 65,
    departs: "Hoy 11:00",
    rate: "50% tarifa",
    status: "Disponible",
  },
  {
    id: "R-124",
    driver: "Ana Rivas",
    from: "Valencia",
    to: "Caracas",
    space: 25,
    departs: "Mañana 06:00",
    rate: "45% tarifa",
    status: "Disponible",
  },
];

export type ProviderKind = "express" | "fabricacion";

export interface Provider {
  id: string;
  tallerId: string;
  inventarioId?: string | undefined;
  name: string;
  zone: string;
  distance: string;
  eta: string;
  kind: ProviderKind;
  detail: string;
  priceUsd: number;
  availableQty?: number | undefined;
  lat?: number | undefined;
  lng?: number | undefined;
  relevance: number;
  matches?: number | undefined;
  unit?: string | undefined;
  category?: string | undefined;
}
