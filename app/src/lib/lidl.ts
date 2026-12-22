// Leest de weekacties van lidl.be. Alleen gebruikt door scripts/promos-ophalen.ts en de tests.
import type { Maat, Product } from './prijslijst.ts'
import { kortingLabel, type Promo } from './promos.ts'
import { leesInhoud } from './tips.ts'

interface LidlPrijs {
  price?: number
  oldPrice?: number
  discount?: { discountText?: string }
  basePrice?: { text?: string }
}
interface LidlRuw {
  fullTitle?: string
  brand?: { name?: string }
  canonicalUrl?: string
  image?: string
  keyfacts?: { wonCategoryPrimary?: string }
  price?: LidlPrijs
  lidlPlus?: { price?: LidlPrijs; highlightText?: string }[]
  /** seconden sinds 1970 */
  storeStartDate?: number
  storeEndDate?: number
}

const MATEN: Record<string, Maat> = { kg: 'kg', l: 'l', stuk: 'stuk', st: 'stuk' }

/** "2 x 500 g - 3,99 EUR/kg", "1 kg" of "/kg" */
function leesPer(tekst: string, prijs: number): Product['per'] | null {
  const m = /(\d+(?:,\d+)?) EUR\/(kg|l|stuk|st)\b/i.exec(tekst)
  // "vanaf": verschillende producten met elk hun eigen prijs per kilo
  if (/vanaf/i.test(tekst)) return null
  if (m) return { prijs: Number(m[1].replace(',', '.')), maat: MATEN[m[2].toLowerCase()] }
  if (/^\/(kg|l)$/i.test(tekst.trim())) return { prijs, maat: MATEN[tekst.trim().slice(1).toLowerCase()] }
  // Meerdere inhouden ("2 x 400 ml - 2 x 500 ml"): dan weten we niet welke jij neemt.
  const inhoud = tekst.includes(' - ') ? null : leesInhoud(tekst)
  return inhoud ? { prijs: Math.round((prijs / inhoud.hoeveel) * 100) / 100, maat: inhoud.maat } : null
}

const ontsnapt = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#0*39;|&#x27;|&apos;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const dag = (seconden?: number) =>
  seconden ? new Date(seconden * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' }) : null

export function leesLidl(html: string): Promo[] {
  const promos = new Map<string, Promo>()
  for (const [, json] of html.matchAll(/data-grid-data="([^"]*)"/g)) {
    const gelezen = JSON.parse(ontsnapt(json)) as LidlRuw | LidlRuw[]
    for (const p of Array.isArray(gelezen) ? gelezen : [gelezen]) {
      const id = p.canonicalUrl
      if (!p.fullTitle || !id?.startsWith('/p/') || promos.has(id)) continue
      const plus = p.lidlPlus?.find((x) => x.price?.price)
      const prijs = p.price?.price ? p.price : plus?.price
      if (!prijs?.price) continue
      const van = prijs.oldPrice || null
      const label = kortingLabel(prijs.discount?.discountText ?? (prijs === plus?.price ? (plus.highlightText ?? '') : ''), prijs.price, van)
      if (!label) continue
      const merk = p.brand?.name?.trim() ?? ''
      const titel = p.fullTitle.replace(/\*+$/, '').trim()
      const inhoud = (prijs.basePrice?.text ?? '').split(/ - (?=[\d,]+ EUR)/)[0].replace(/^\/kg$/, 'per kg')
      promos.set(id, {
        keten: 'Lidl', id, merk,
        naam: merk && titel.startsWith(merk) ? titel.slice(merk.length).trim() || titel : titel,
        inhoud,
        // De eerste twee niveaus zeggen niets: "Werelden van nood/Eten en dichtbij voedsel/Dranken/…"
        groep: (p.keyfacts?.wonCategoryPrimary ?? '').split('/').slice(2).join('/'),
        prijs: prijs.price, van, label, per: leesPer(prijs.basePrice?.text ?? '', prijs.price),
        begin: dag(p.storeStartDate), einde: dag(p.storeEndDate),
        ...(p.image && { foto: p.image }),
        ...(prijs === plus?.price && { app: 'Lidl Plus-app' }),
      })
    }
  }
  return [...promos.values()]
}
