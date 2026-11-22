const formatter = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 0 })

export function money(value: number): string {
  return `$ ${formatter.format(Math.round(value))}`
}

export function hours(value: number): string {
  return `${value} h`
}

export function pct(value: number): string {
  return `${Math.round(value * 100)} %`
}
