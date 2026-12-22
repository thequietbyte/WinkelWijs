// Leest de productpagina's van aldi.be. Alleen gebruikt door scripts/prijzen-ophalen.ts en de tests;
// de app zelf leest het resultaat in public/data/prijzen-aldi.json.
import type { Maat, Product } from './prijslijst'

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

/** Alle producten op één categoriepagina. Zonder prijs per kg, liter of stuk valt er niets te vergelijken; die slaan we over. */
export function leesTegels(html: string, groep: string): Product[] {
  const producten: Product[] = []
  for (const tegel of html.split(/<div class="product-tile"/).slice(1)) {
    const veld = (id: string) => {
      const m = new RegExp(`data-testid="${id}"[^>]*>(.*?)</(?:p|h\\d|span)>`, 's').exec(tegel)
      return m ? tekst(m[1]) : ''
    }
    const naam = veld('product-name')
    const pad = /href="https:\/\/www\.aldi\.be(\/product\/[^"?#]+)"/.exec(tegel)?.[1]
    const prijs = Number(veld('tag-current-price-amount').replace(',', '.'))
    const per = /^per (.+?) ?= ?(\d+(?:[.,]\d+)?)$/.exec(veld('tag-base-price'))
    const maat = per ? MATEN[per[1]] : undefined
    const foto = /scene7\.com\/is\/image\/aldinord\/([^?"\s]+)/.exec(tegel)?.[1]
    if (!naam || !pad || !(prijs > 0) || !per || !maat) continue
    producten.push({
      id: pad,
      naam,
      merk: veld('brand-name').replace(/[®™]/g, '').trim(),
      groep,
      prijs,
      inhoud: veld('tag-sales-unit'),
      per: { prijs: Number(per[2].replace(',', '.')), maat },
      ...(foto && { foto }),
    })
  }
  return producten
}

const OVERSLAAN = /^(aldi-merken|eindejaarsassortiment|speciaal-assortiment)\b/

/** Categorieën (twee niveaus diep) waar een pagina naar verwijst, zonder lijsten die andere categorieën herhalen. */
export function leesGroepen(html: string): string[] {
  const paden = [...html.matchAll(/href="(?:https:\/\/www\.aldi\.be)?\/producten\/([a-z0-9-]+\/[a-z0-9-]+)\.html"/g)]
  return [...new Set(paden.map((m) => m[1]))].filter((g) => !OVERSLAAN.test(g)).sort()
}
