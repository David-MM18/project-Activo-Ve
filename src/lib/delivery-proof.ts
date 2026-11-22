/**
 * Evidencia de entrega y código QR de la beta. Son reglas puras, cubiertas por pruebas.
 */
export type DeliveryProof = {
  routeId: string;
  evidenceName: string;
  qr: string;
  receiver: string;
  consent: boolean;
  signerRole: "comprador" | "conductor";
};
export function deliveryQr(routeId: string) {
  return `activo-ve:entrega:beta:${routeId}`;
}
export function validDeliveryProof(routeId: string, proof?: DeliveryProof) {
  return (
    !!proof &&
    proof.signerRole === "comprador" &&
    proof.routeId === routeId &&
    proof.evidenceName.trim().length > 0 &&
    proof.qr === deliveryQr(routeId) &&
    proof.receiver.trim().length > 0 &&
    proof.consent
  );
}
