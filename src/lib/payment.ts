export const paymentMethods = [
  { id: "transferencia", label: "Transferencia bancaria", currency: "Bs", detail: "Cuenta bancaria del vendedor" },
  { id: "zelle", label: "Zelle", currency: "USD", detail: "Correo Zelle del vendedor" },
  { id: "paypal", label: "PayPal", currency: "USD", detail: "Correo PayPal del vendedor" },
  { id: "binance", label: "Binance", currency: "USD", detail: "Identificador Binance del vendedor" },
] as const;

export type PaymentMethod = (typeof paymentMethods)[number]["id"];

export function validatePaymentReference(reference: string) {
  return reference.trim().length > 0;
}