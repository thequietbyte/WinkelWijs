import type { Maat, Product } from './prijslijst.ts'
import { kortingLabel, type Promo } from './promos.ts'

/** Een product in de dagelijkse bestanden van github.com/BelgianNoise/colruyt-products-scraper. */
export interface ColruytRuw {
  LongName: string
  brand?: string
  content?: string
  commercialArticleNumber: string
  topCategoryName?: string
  thumbNail?: string
  isPriceAvailable?: boolean
  inPromo?: boolean
  /** dd-mm-jjjj */
  promotion?: { publicationStartDate?: string; publicationEndDate?: string }[]
  price?: { basicPrice?: number; measurementUnit?: string; measurementUnitPrice?: number; quantityPrice?: number; quantityPriceQuantity?: string }
  /** per kg verkocht */
  IsWeightArticle?: boolean
}

const MATEN: Record<string, Maat> = { K: 'kg', L: 'l', S: 'stuk' }

export function leesColruyt(ruw: ColruytRuw[]): Product[] {
  return ruw.flatMap((p) => {
    const { basicPrice = 0, measurementUnit = '', measurementUnitPrice = 0 } = p.price ?? {}
    const maat = MATEN[measurementUnit]
    if (!p.isPriceAvailable || !maat || basicPrice <= 0 || measurementUnitPrice <= 0) return []
    const merk = p.brand?.trim() ?? ''
    const volledig = p.LongName.replace(/\s+/g, ' ').trim()
    const naam = merk && volledig.toLowerCase().startsWith(merk.toLowerCase()) ? volledig.slice(merk.length).trim() : volledig
    const foto = /std\.lang\.all\/(.+)\.jpg$/.exec(p.thumbNail ?? '')?.[1]
    const { quantityPrice = 0, quantityPriceQuantity } = p.price ?? {}
    const aantal = Number(quantityPriceQuantity)
    const vanaf = !p.IsWeightArticle && Number.isInteger(aantal) && aantal > 1 && quantityPrice > 0 && quantityPrice < basicPrice ? { aantal, prijs: quantityPrice } : null
    // De inhoud staat al achteraan in de naam.
    return [{ id: p.commercialArticleNumber, merk, naam: naam || volledig, inhoud: '', groep: p.topCategoryName ?? '', prijs: basicPrice, per: { prijs: measurementUnitPrice, maat }, ...(foto && { foto }), ...(vanaf && { vanaf }) }]
  })
}

const datum = (d = '') => (/^\d\d-\d\d-\d{4}$/.test(d) ? d.split('-').reverse().join('-') : null)

/** De prijs van elk artikel dat toen niet in promotie was. */
export const gewonePrijzen = (ruw: ColruytRuw[]) =>
  new Map(ruw.filter((p) => !p.inPromo && p.isPriceAvailable && (p.price?.basicPrice ?? 0) > 0).map((p) => [p.commercialArticleNumber, p.price!.basicPrice!]))

/** Kleinere prijsdalingen noemen we geen korting. */
const MIN_KORTING = 0.03

/**
 * Artikelen die in promotie zijn. Hoe groot de korting is, staat niet in de openbare bestanden. `vroeger` geeft de prijs
 * van voor de promotie: is die hoger, dan kennen we de korting toch. Anders blijft `label` leeg (bv. korting vanaf 2 stuks).
 */
export function leesColruytPromos(ruw: ColruytRuw[], vandaag: string, vroeger: (id: string, begin: string) => number | undefined = () => undefined): Promo[] {
  const promos = new Map<string, Pick<Promo, 'begin' | 'einde'>>()
  for (const p of ruw) {
    if (!p.inPromo) continue
    const lopend = (p.promotion ?? [])
      .map((x) => ({ begin: datum(x.publicationStartDate), einde: datum(x.publicationEndDate) }))
      .filter((x) => x.einde && x.einde >= vandaag)
      .sort((a, b) => (a.begin ?? '').localeCompare(b.begin ?? ''))[0]
    if (lopend) promos.set(p.commercialArticleNumber, lopend)
  }
  return leesColruyt(ruw).flatMap((p) => {
    const periode = promos.get(p.id)
    if (!periode) return []
    const oud = periode.begin ? vroeger(p.id, periode.begin) : undefined
    const van = oud && p.prijs <= oud * (1 - MIN_KORTING) ? oud : null
    return [{ ...p, keten: 'Colruyt', van, label: kortingLabel('', p.prijs, van), ...periode }]
  })
}

const datumVan = (sleutel: string) => /(\d{4}-\d{2}-\d{2})[^/]*$/.exec(sleutel)?.[1] ?? ''

/** Nieuwste bestand in een S3-lijst (ListObjectsV2), eventueel van voor een bepaalde dag. De namen beginnen met de datum. */
export const nieuwsteBestand = (xml: string, voor = '9') =>
  [...xml.matchAll(/<Key>([^<]+\.json)<\/Key>/g)].map((m) => m[1]).filter((k) => datumVan(k) < voor).sort().at(-1)
