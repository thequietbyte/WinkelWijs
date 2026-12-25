import { geldigePromos, promoSleutel, zoekPromos, type PromoBestand } from './promos.ts'
import type { WachtInvoer } from './wacht.ts'

export interface Melding {
  titel: string
  regels: string[]
  /** sleutels van alle promoties die nu gemeld zijn */
  gezien: string[]
}

const kort = (naam: string) => (naam.length > 40 ? `${naam.slice(0, 39).trimEnd()}…` : naam)

/** Nieuwe promoties die vandaag gelden, of null als er niets nieuws is. */
export function maakMelding({ vaak, ketens, afgewezen }: WachtInvoer, bestand: PromoBestand, gezien: string[], vandaag: string): Melding | null {
  const al = new Set(gezien)
  const nieuw = zoekPromos(vaak, geldigePromos(bestand, vandaag), ketens, new Set(afgewezen), vandaag).flatMap(({ aankoop, promos }) => {
    const p = promos.filter((x) => (x.promo.begin ?? '') <= vandaag && !al.has(promoSleutel(x.promo)))
    return p.length > 0 ? [{ aankoop, promos: p }] : []
  })
  if (nieuw.length === 0) return null
  return {
    titel: nieuw.length === 1 ? 'Promo op iets wat je vaak koopt' : `${nieuw.length} promo’s op wat je vaak koopt`,
    regels: nieuw.map(({ aankoop, promos: [{ promo, soort }] }) => {
      const naam = soort === 'merk' || soort === 'type' || soort === 'variant' ? `${promo.merk} ${promo.naam}`.trim() : aankoop.naam
      return `${kort(naam)}: ${promo.label || 'promotie'} bij ${promo.keten}`
    }),
    gezien: nieuw.flatMap((n) => n.promos.map((x) => promoSleutel(x.promo))),
  }
}
