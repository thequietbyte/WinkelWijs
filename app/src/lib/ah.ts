import type { Product } from './prijslijst'
import { artikelSleutel, leesInhoud } from './tips.ts'

/** Een winkel in het bestand van github.com/supermarkt/checkjebon: naam, link, prijs en inhoud. */
export interface CheckjebonWinkel {
  n: string
  d: { n: string; l: string; p: number; s: string | null }[]
}

/**
 * Albert Heijn in Nederland. Het bestand noemt geen merken: die herkennen we aan `merken` uit de andere prijslijsten,
 * anders kunnen we niet zien wat hetzelfde artikel is.
 */
export function leesAh(winkels: CheckjebonWinkel[], merken: string[]): Product[] {
  const bekend = new Set(merken.map(artikelSleutel).filter((m) => m.length > 1))
  const merkVan = (naam: string) => {
    const delen = naam.split(' ')
    for (let n = Math.min(4, delen.length); n > 0; n--) {
      const begin = delen.slice(0, n).join(' ')
      if (bekend.has(artikelSleutel(begin))) return begin
    }
    return ''
  }
  return (winkels.find((w) => w.n === 'ah')?.d ?? []).flatMap((p) => {
    const maat = p.s ?? ''
    const inhoud = /^per stuk$/i.test(maat) ? { hoeveel: 1, maat: 'stuk' as const } : /per kilo/i.test(maat) ? { hoeveel: 1, maat: 'kg' as const } : leesInhoud(maat)
    // "2 pers | 30 min" is een maaltijdpakket.
    if (!inhoud || !(p.p > 0) || /pers/.test(maat)) return []
    const volledig = p.n.replace(/\s+/g, ' ').trim()
    const merk = volledig.startsWith('AH ') ? 'AH' : merkVan(volledig)
    return [{
      id: p.l, merk, naam: volledig.slice(merk.length).trim() || volledig, inhoud: maat, groep: '', prijs: p.p,
      per: { prijs: Math.round((p.p / inhoud.hoeveel) * 1000) / 1000, maat: inhoud.maat },
    }]
  })
}
