// Leest de productpagina's van aldi.be. Alleen gebruikt door scripts/aldi-ophalen.ts en de tests;
// de app zelf leest het resultaat in public/data/aldi.json.

export interface AldiProduct {
  /** pad van de productpagina, zonder domein */
  pad: string
  naam: string
  merk: string
  /** soort product volgens Aldi, bv. "zuivel-eieren-en-boter/melk" */
  groep: string
  prijs: number
  /** verpakking zoals op de site, bv. "6 x 50 cl" */
  inhoud: string
  /** prijs per kg, l, stuk, ... zoals Aldi die zelf vermeldt */
  perEenheid: { prijs: number; eenheid: string } | null
}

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

/** Alle producten op één categoriepagina. Tegels zonder prijs worden overgeslagen. */
export function leesTegels(html: string, groep: string): AldiProduct[] {
  const producten: AldiProduct[] = []
  for (const tegel of html.split(/<div class="product-tile"/).slice(1)) {
    const veld = (id: string) => {
      const m = new RegExp(`data-testid="${id}"[^>]*>(.*?)</(?:p|h\\d|span)>`, 's').exec(tegel)
      return m ? tekst(m[1]) : ''
    }
    const naam = veld('product-name')
    const pad = /href="https:\/\/www\.aldi\.be(\/product\/[^"?#]+)"/.exec(tegel)?.[1]
    const prijs = Number(veld('tag-current-price-amount').replace(',', '.'))
    if (!naam || !pad || !(prijs > 0)) continue
    const per = /^per (.+?) ?= ?(\d+(?:[.,]\d+)?)$/.exec(veld('tag-base-price'))
    producten.push({
      pad,
      naam,
      merk: veld('brand-name').replace(/[®™]/g, '').trim(),
      groep,
      prijs,
      inhoud: veld('tag-sales-unit'),
      perEenheid: per ? { prijs: Number(per[2].replace(',', '.')), eenheid: per[1] } : null,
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
