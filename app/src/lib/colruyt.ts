import type { Maat, Product } from './prijslijst.ts'
import { rond } from './bedrag.ts'
import { EXTRA_LAAG, type Promo } from './promos.ts'

/** Een product in de dagelijkse bestanden van github.com/BelgianNoise/colruyt-products-scraper. */
export interface ColruytRuw {
  LongName: string
  brand?: string
  content?: string
  commercialArticleNumber: string
  productId?: string | number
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

/** Een artikel in het bestand "prettige prijzen" van dezelfde bron: alles wat nu minstens 5% onder zijn gemiddelde van de laatste 30 dagen zit. */
export interface LaagRuw {
  productId: string | number
  /** korting per hoeveelheid, "15_2_S,25_3_S": 15% vanaf 2 stuks, 25% vanaf 3 stuks. Met G in gram. Leeg zonder zo'n korting. */
  benefit?: string
  thirtyDayAvg?: number
}

/** Een prijs die zoveel onder het gemiddelde van de laatste 30 dagen zit, melden we ook als het geen promotie is. */
const MIN_EXTRA_LAAG = 0.15
/** Vanaf dit verschil met het gemiddelde tonen we het bij een promotie. */
const MIN_GEMIDDELD = 0.05

/** "15_2_S,25_3_S" → de trappen, kleinste hoeveelheid eerst */
const leesTrappen = (benefit = '') =>
  benefit
    .split(',')
    .flatMap((t) => {
      const m = /^(\d+(?:\.\d+)?)_(\d+)_([SG])$/.exec(t.trim())
      return m && Number(m[1]) > 0 && Number(m[1]) < 100 ? [{ procent: Number(m[1]), vanaf: Number(m[2]), gram: m[3] === 'G' }] : []
    })
    .sort((a, b) => a.vanaf - b.vanaf)

function trapLabel(trappen: ReturnType<typeof leesTrappen>): string {
  const delen = trappen.map(({ procent, vanaf, gram }) => {
    const min = `-${Math.floor(procent)}%`
    if (gram) return `${min} vanaf ${vanaf >= 1000 ? `${String(vanaf / 1000).replace('.', ',')} kg` : `${vanaf} g`}`
    return vanaf > 1 ? `${min} vanaf ${vanaf}` : min
  })
  const laatste = trappen.at(-1)
  return delen.join(', ') + (laatste && !laatste.gram && laatste.vanaf > 1 ? ' stuks' : '')
}

/**
 * Artikelen die in promotie zijn, en artikelen die nu opvallend minder kosten dan gewoonlijk. `laag` zegt hoe groot de
 * korting is. `prijs` is de prijs van de eerste trap: met "-25% vanaf 2 stuks" wat je per stuk betaalt als je er 2 neemt.
 * `vorige` zijn de promoties van gisteren: zo weten we sinds wanneer iets extra laag geprijsd is.
 */
export function leesColruytPromos(ruw: ColruytRuw[], vandaag: string, laag: LaagRuw[] = [], vorige: Pick<Promo, 'id' | 'label' | 'begin'>[] = []): Promo[] {
  const perProduct = new Map(laag.map((l) => [String(l.productId), l]))
  const sinds = new Map(vorige.filter((p) => p.label === EXTRA_LAAG).map((p) => [p.id, p.begin]))
  const bijArtikel = new Map<string, { periode?: Pick<Promo, 'begin' | 'einde'>; laag?: LaagRuw }>()
  for (const p of ruw) {
    const lopend = (p.inPromo ? (p.promotion ?? []) : [])
      .map((x) => ({ begin: datum(x.publicationStartDate), einde: datum(x.publicationEndDate) }))
      .filter((x) => x.einde && x.einde >= vandaag)
      .sort((a, b) => (a.begin ?? '').localeCompare(b.begin ?? ''))[0]
    bijArtikel.set(p.commercialArticleNumber, { periode: lopend, laag: perProduct.get(String(p.productId)) })
  }
  return leesColruyt(ruw).flatMap((p): Promo[] => {
    delete p.vanaf // de promotie heeft haar eigen aantal
    const { periode, laag: l } = bijArtikel.get(p.id) ?? {}
    const gemiddelde = l?.thirtyDayAvg ?? 0
    const gemiddeld = p.prijs <= gemiddelde * (1 - MIN_GEMIDDELD) ? { gemiddeld: rond(gemiddelde) } : {}
    const trappen = leesTrappen(l?.benefit)
    if (periode && trappen.length > 0) {
      const [{ procent, vanaf, gram }] = trappen
      const factor = 1 - procent / 100
      return [{
        ...p, keten: 'Colruyt', prijs: rond(p.prijs * factor), per: { ...p.per, prijs: rond(p.per.prijs * factor) }, van: p.prijs,
        label: trapLabel(trappen), ...(!gram && vanaf > 1 && { aantal: vanaf }), ...gemiddeld, ...periode,
      }]
    }
    if (p.prijs <= gemiddelde * (1 - MIN_EXTRA_LAAG)) {
      return [{ ...p, keten: 'Colruyt', van: null, label: EXTRA_LAAG, ...gemiddeld, ...(periode ?? { begin: sinds.get(p.id) ?? vandaag, einde: null }) }]
    }
    return periode ? [{ ...p, keten: 'Colruyt', van: null, label: '', ...gemiddeld, ...periode }] : []
  })
}

/** Nieuwste bestand in een S3-lijst (ListObjectsV2). De namen beginnen met de datum. */
export const nieuwsteBestand = (xml: string) =>
  [...xml.matchAll(/<Key>([^<]+\.json)<\/Key>/g)].map((m) => m[1]).sort().at(-1)
