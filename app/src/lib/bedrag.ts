/** Rondt af op hele centen. */
export function rond(n: number): number {
  return Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100
}

export function getal(n: number): string {
  return n.toFixed(2).replace('.', ',')
}

export function euro(n: number): string {
  return `${n < 0 ? '−' : ''}€\u00a0${Math.abs(n).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** Leest een getal zoals mensen het typen ("2,39" of "2.39"). Geeft null als het geen getal is. */
export function leesGetal(tekst: string): number | null {
  const schoon = tekst.replace(/[€\s]/g, '').replace('−', '-').replace(',', '.')
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(schoon)) return null
  return Number(schoon)
}

/** Voor invoervelden: minstens 2 decimalen, meer als het nodig is om de som te laten kloppen. */
export function alsInvoer(n: number, minDecimalen = 2): string {
  const kort = n.toFixed(minDecimalen)
  return (Math.abs(Number(kort) - n) < 1e-9 ? kort : String(Number(n.toFixed(4)))).replace('.', ',')
}
