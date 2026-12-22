// Leest de productpagina's van aldi.be. Alleen gebruikt door scripts/prijzen-ophalen.ts en de tests;
// de app zelf leest het resultaat in public/data/prijzen-aldi.json.
import type { Maat, Product } from './prijslijst.ts'
import { kortingLabel, type Promo } from './promos.ts'

const MATEN: Record<string, Maat> = { kg: 'kg', l: 'l', 'st.': 'stuk', wasbeurt: 'stuk' }

const tekst = (html: string) =>
  html
    .replace(/<!--.*?-->/gs, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const veldVan = (tegel: string) => (id: string) => {
  const m = new RegExp(`data-testid="${id}"[^>]*>(.*?)</(?:p|h\\d|span)>`, 's').exec(tegel)
  return m ? tekst(m[1]) : ''
}
const bedrag = (s: string) => Number(s.replace(',', '.'))

/** `per` is null als de winkel geen prijs per kg, liter of stuk vermeldt. */
function leesTegel(tegel: string, groep: string): (Omit<Product, 'per'> & { per: Product['per'] | null }) | null {
  const veld = veldVan(tegel)
  const naam = veld('product-name')
  const pad = /href="https:\/\/www\.aldi\.be(\/product\/[^"?#]+)"/.exec(tegel)?.[1]
  const prijs = bedrag(veld('tag-current-price-amount'))
  const per = /^per (.+?) ?= ?(\d+(?:[.,]\d+)?)$/.exec(veld('tag-base-price'))
  const maat = per ? MATEN[per[1]] : undefined
  const foto = /scene7\.com\/is\/image\/aldinord\/([^?"\s]+)/.exec(tegel)?.[1]
  if (!naam || !pad || !(prijs > 0)) return null
  return {
    id: pad,
    naam,
    merk: veld('brand-name').replace(/[®™]/g, '').trim(),
    groep,
    prijs,
    inhoud: veld('tag-sales-unit'),
    per: per && maat ? { prijs: bedrag(per[2]), maat } : null,
    ...(foto && { foto }),
  }
}

const TEGEL = '<div class="product-tile"'

/** Alle producten op één categoriepagina. Zonder prijs per kg, liter of stuk valt er niets te vergelijken; die slaan we over. */
export function leesTegels(html: string, groep: string): Product[] {
  return html.split(TEGEL).slice(1).flatMap((tegel) => {
    const p = leesTegel(tegel, groep)
    return p?.per ? [{ ...p, per: p.per }] : []
  })
}

/** "23/12" zonder jaar: het jaar waarin die dag het dichtst bij vandaag ligt. */
function volledigeDatum(dag: string, maand: string, vandaag: string): string {
  const jaar = Number(vandaag.slice(0, 4))
  const afstand = (d: string) => Math.abs(Date.parse(d) - Date.parse(vandaag))
  return [jaar - 1, jaar, jaar + 1]
    .map((j) => `${j}-${maand.padStart(2, '0')}-${dag.padStart(2, '0')}`)
    .sort((a, b) => afstand(a) - afstand(b))[0]
}

/**
 * De promoties op aldi.be/aanbiedingen.html. De datums staan in de titel boven een blok tegels:
 * "Verspromo van maandag 21/12 t.e.m. zaterdag 26/12". Van een deel van de blokken geeft Aldi geen einddatum.
 */
export function leesAldiPromos(html: string, vandaag: string, groepVan: (id: string) => string = () => ''): Promo[] {
  const promos: Promo[] = []
  let begin: string | null = null
  let einde: string | null = null
  let app: string | undefined
  for (const stuk of html.split(TEGEL).map((deel, i) => ({ deel, tegel: i > 0 }))) {
    if (stuk.tegel) {
      const p = leesTegel(stuk.deel, '')
      const veld = veldVan(stuk.deel)
      const van = bedrag(veld('tag-cross-price-label')) || null
      const label = p && kortingLabel(veld('tag-promo-label'), p.prijs, van)
      if (p && label) promos.push({ ...p, keten: 'Aldi', groep: groepVan(p.id), van, label, begin, einde, ...(app && { app }) })
    }
    // De titel van het volgende blok staat na de laatste tegel van het vorige.
    for (const [, , kop] of stuk.deel.matchAll(/<h([1-4])[^>]*>(.*?)<\/h\1>/gs)) {
      const titel = tekst(kop)
      const [van, tot] = [...titel.matchAll(/(\d{1,2})\/(\d{1,2})/g)].map((m) => volledigeDatum(m[1], m[2], vandaag))
      if (!van) continue
      begin = van
      einde = tot ?? null
      app = /app-promo/i.test(titel) ? 'Aldi-app' : undefined
    }
  }
  return promos
}

const OVERSLAAN = /^(aldi-merken|eindejaarsassortiment|speciaal-assortiment)\b/

/** Categorieën (twee niveaus diep) waar een pagina naar verwijst, zonder lijsten die andere categorieën herhalen. */
export function leesGroepen(html: string): string[] {
  const paden = [...html.matchAll(/href="(?:https:\/\/www\.aldi\.be)?\/producten\/([a-z0-9-]+\/[a-z0-9-]+)\.html"/g)]
  return [...new Set(paden.map((m) => m[1]))].filter((g) => !OVERSLAAN.test(g)).sort()
}
