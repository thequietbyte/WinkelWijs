// Nederlandse prijzen van github.com/supermarkt/checkjebon. Alleen gebruikt door scripts/prijzen-ophalen.ts en de tests.
import type { Product } from './prijslijst.ts'
import { artikelSleutel, leesInhoud } from './tips.ts'

/** Een winkel in het bestand van checkjebon: naam, link, prijs en inhoud. */
export interface CheckjebonWinkel {
  n: string
  d: { n: string; l: string; p: number; s: string | null }[]
}

/** Herkent het merk vooraan in een naam. `merken` komt uit de prijslijsten van andere winkels. */
export function merkZoeker(merken: string[]): (naam: string) => string {
  const bekend = new Set(merken.map(artikelSleutel).filter((m) => m.length > 1))
  return (naam) => {
    const delen = naam.split(' ')
    for (let n = Math.min(4, delen.length); n > 0; n--) {
      const begin = delen.slice(0, n).join(' ')
      if (bekend.has(artikelSleutel(begin))) return begin
    }
    return ''
  }
}

/** Het huismerk staat vooraan in de naam: "AH Halfvolle melk", "Jumbo's Truffel Mayonaise". */
const HUISMERK: Record<string, [merk: string, begin: RegExp]> = {
  ah: ['AH', /^AH /],
  jumbo: ['Jumbo', /^Jumbo(?:['’]s)? /],
}

/**
 * De Nederlandse prijzen van `winkel`. Het bestand noemt geen merken: die herkennen we aan `merken`, anders kunnen we
 * niet zien wat hetzelfde artikel is.
 */
export function leesCheckjebon(winkels: CheckjebonWinkel[], winkel: 'ah' | 'jumbo', merken: string[]): Product[] {
  const merkVan = merkZoeker(merken)
  const [huismerk, reHuismerk] = HUISMERK[winkel]
  return (winkels.find((w) => w.n === winkel)?.d ?? []).flatMap((p) => {
    const volledig = p.n.replace(/\s+/g, ' ').trim()
    // Jumbo zet de inhoud meestal alleen in de naam.
    const maat = p.s ?? ''
    const inhoud = /^per stuk$/i.test(maat) ? { hoeveel: 1, maat: 'stuk' as const } : /per kilo/i.test(maat) ? { hoeveel: 1, maat: 'kg' as const } : (leesInhoud(maat) ?? leesInhoud(volledig))
    // "2 pers | 30 min" is een maaltijdpakket.
    if (!inhoud || !(p.p > 0) || /pers/.test(maat)) return []
    const eigen = reHuismerk.exec(volledig)?.[0].trim()
    const merk = eigen ?? merkVan(volledig)
    return [{
      id: p.l, merk: eigen ? huismerk : merk, naam: volledig.slice(merk.length).trim() || volledig, inhoud: maat, groep: '', prijs: p.p,
      per: { prijs: Math.round((p.p / inhoud.hoeveel) * 1000) / 1000, maat: inhoud.maat },
    }]
  })
}
