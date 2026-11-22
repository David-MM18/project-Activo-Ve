export type Priority = "critica" | "alta" | "media";
export const priorityLabel: Record<Priority, string> = { critica: "Crítica", alta: "Alta", media: "Media" };

export type Order = {
  id: string; title: string; plant: string; type: "Repuesto" | "Fabricación" | "Insumo";
  priority: Priority; urgency: "Express" | "Programada"; slaHours: number; elapsedHours: number;
  status: string; people: string[]; detail: string;
};

export const orders: Order[] = [
  { id: "OC-2041", title: "Eje reductor línea 3", plant: "Alimentos del Centro", type: "Fabricación", priority: "critica", urgency: "Express", slaHours: 18, elapsedHours: 7, status: "En fabricación", people: ["MR", "LG", "JP"], detail: "Eje de acero 4140, Ø65mm x 420mm, chavetero DIN 6885. Línea detenida parcialmente." },
  { id: "OC-2039", title: "Motor 15HP trifásico", plant: "Envases Carabobo", type: "Repuesto", priority: "alta", urgency: "Express", slaHours: 8, elapsedHours: 5, status: "En ruta", people: ["AS", "KT"], detail: "Motor WEG 15HP 1750rpm, carcasa 160M. Disponible en Valencia." },
  { id: "OC-2035", title: "Rodamientos SKF 6310", plant: "Plásticos Los Guayos", type: "Insumo", priority: "media", urgency: "Programada", slaHours: 48, elapsedHours: 12, status: "Cotizando", people: ["DV"], detail: "Lote de 24 rodamientos 6310-2RS." },
  { id: "OC-2030", title: "Bocina de bronce prensa", plant: "Metalúrgica Tocuyito", type: "Fabricación", priority: "alta", urgency: "Programada", slaHours: 36, elapsedHours: 30, status: "Lista para entrega", people: ["MR", "PC"], detail: "Bocina SAE 64 a medida según plano rev. B." },
];

export const expressResults = [
  { name: "Rodamientos & Ejes Valencia", distance: "4.2 km", eta: "2 h", stock: "En stock (3 und.)", rating: 4.8 },
  { name: "Suministros Industriales Flor Amarilla", distance: "9.8 km", eta: "4 h", stock: "En stock (1 und.)", rating: 4.5 },
];
export const fabResults = [
  { name: "Tornería Hermanos Pérez", distance: "6.1 km", eta: "18 h", capacity: "Puede fabricarla", rating: 4.9 },
  { name: "Metalmecánica San Diego", distance: "12.4 km", eta: "26 h", capacity: "Requiere acero 4140", rating: 4.6 },
];

export const chat = [
  { from: "planta", text: "Buenas, necesitamos el eje según el plano adjunto. ¿Pueden fabricarlo hoy?", time: "05:02" },
  { from: "vendedor", text: "Sí. Tenemos torno CNC libre. Nos falta el bloque de acero 4140, está en Caracas.", time: "05:06" },
  { from: "planta", text: "¿Tiempo y presupuesto estimado?", time: "05:07" },
  { from: "vendedor", text: "Lo hago por $420 (Bs a tasa del día) y lo tengo listo en 18 horas, incluyendo traer el acero con un flete de retorno.", time: "05:11" },
];

export const routes = [
  { id: "R-118", driver: "Carlos Mendoza", from: "Caracas", to: "Valencia", space: 40, departs: "Hoy 08:30", rate: "50% tarifa", status: "Asignado a OC-2041" },
  { id: "R-121", driver: "Yorman Díaz", from: "Puerto Cabello", to: "Valencia", space: 65, departs: "Hoy 11:00", rate: "50% tarifa", status: "Disponible" },
  { id: "R-124", driver: "Ana Rivas", from: "Valencia", to: "Caracas", space: 25, departs: "Mañana 06:00", rate: "45% tarifa", status: "Disponible" },
];

export const inventory = [
  { name: "Acero 4140 barra Ø70", qty: 12, unit: "m", level: 60 },
  { name: "Bronce SAE 64", qty: 3, unit: "bloques", level: 20 },
  { name: "Rodamientos 6310", qty: 40, unit: "und.", level: 85 },
];

export type ProviderKind = "express" | "fabricacion";

export interface Provider {
  id: string;
  name: string;
  zone: string;
  distance: string;
  eta: string;
  kind: ProviderKind;
  detail: string;
  priceUsd: number;
  rating: number;
}

export const providers: Provider[] = [
  { id: "px-1", name: "Rodamientos & Ejes Valencia", zone: "Zona Industrial Sur", distance: "4.2 km", eta: "2 h", kind: "express", detail: "En stock (3 und.)", priceUsd: 320, rating: 4.8 },
  { id: "px-2", name: "Suministros Industriales Flor Amarilla", zone: "Flor Amarilla", distance: "9.8 km", eta: "4 h", kind: "express", detail: "En stock (1 und.)", priceUsd: 290, rating: 4.5 },
  { id: "pf-1", name: "Tornería Hermanos Pérez", zone: "San Diego", distance: "6.1 km", eta: "18 h", kind: "fabricacion", detail: "Puede fabricarla · torno CNC", priceUsd: 420, rating: 4.9 },
  { id: "pf-2", name: "Metalmecánica San Diego", zone: "San Diego", distance: "12.4 km", eta: "26 h", kind: "fabricacion", detail: "Requiere acero 4140", priceUsd: 380, rating: 4.6 },
];

