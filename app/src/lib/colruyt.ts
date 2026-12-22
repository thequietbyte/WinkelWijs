import type { Maat, Product } from './prijslijst'

/** Een product in de dagelijkse bestanden van github.com/BelgianNoise/colruyt-products-scraper. */
export interface ColruytRuw {
  LongName: string
  brand?: string
  content?: string
  commercialArticleNumber: string
  topCategoryName?: string
  thumbNail?: string
  isPriceAvailable?: boolean
  price?: { basicPrice?: number; measurementUnit?: string; measurementUnitPrice?: number }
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
    // De inhoud staat al achteraan in de naam.
    return [{ id: p.commercialArticleNumber, merk, naam: naam || volledig, inhoud: '', groep: p.topCategoryName ?? '', prijs: basicPrice, per: { prijs: measurementUnitPrice, maat }, ...(foto && { foto }) }]
  })
}

/** Nieuwste bestand in een S3-lijst (ListObjectsV2). De namen beginnen met de datum. */
export const nieuwsteBestand = (xml: string) => [...xml.matchAll(/<Key>([^<]+\.json)<\/Key>/g)].map((m) => m[1]).sort().at(-1)
