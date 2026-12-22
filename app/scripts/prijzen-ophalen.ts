// Haalt prijslijsten op en schrijft ze naar public/data/prijzen-<winkel>.json.
// Draait wekelijks in GitHub Actions (zie .github/workflows/prijzen.yml).
// Gebruik: node scripts/prijzen-ophalen.ts aldi|colruyt|ah
import { readFileSync, writeFileSync } from 'node:fs'
import { leesAh, type CheckjebonWinkel } from '../src/lib/ah.ts'
import { leesGroepen, leesTegels } from '../src/lib/aldi.ts'
import { leesColruyt, nieuwsteBestand, type ColruytRuw } from '../src/lib/colruyt.ts'
import { pakIn, type Bestand, type Prijslijst, type Product } from '../src/lib/prijslijst.ts'

const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function haal(url: string): Promise<string> {
  for (let poging = 1; ; poging++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'WinkelWijs-prijzen-script/1.0' }, signal: AbortSignal.timeout(60_000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (poging >= 3) throw new Error(`${url}: ${e instanceof Error ? e.message : e}`)
      await wacht(poging * 10_000)
    }
  }
}

/** Het assortiment op aldi.be. robots.txt laat deze pagina's toe; we lezen ze traag, één per keer. */
async function aldi(): Promise<Prijslijst> {
  const site = 'https://www.aldi.be/producten'
  // Sommige categorieën staan niet op de overzichtspagina, maar wel in het menu van een andere categorie.
  const groepen = new Set(leesGroepen(await haal(`${site}.html`)))
  const producten = new Map<string, Product>()
  for (const groep of groepen) {
    await wacht(1500)
    const html = await haal(`${site}/${groep}.html`)
    // Een Set die tijdens de lus groeit, wordt helemaal afgelopen.
    for (const g of leesGroepen(html)) groepen.add(g)
    const gevonden = leesTegels(html, groep)
    console.log(`${groep}: ${gevonden.length}`)
    // Een product dat in twee categorieën staat, hoort bij de eerste.
    for (const p of gevonden) if (!producten.has(p.id)) producten.set(p.id, p)
  }
  return { keten: 'Aldi', bijgewerkt: new Date().toISOString(), producten: [...producten.values()] }
}

/** De openbare dagelijkse bestanden van github.com/BelgianNoise/colruyt-products-scraper (winkel 605). */
async function colruyt(): Promise<Prijslijst> {
  const bak = 'https://s3.nasaj.be/colruyt-data'
  const vanaf = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const sleutel = nieuwsteBestand(await haal(`${bak}?list-type=2&prefix=products/605/&start-after=products/605/${vanaf}`))
  if (!sleutel) throw new Error('Geen Colruyt-bestand van de laatste twee weken gevonden')
  console.log(sleutel)
  const datum = /(\d{4}-\d{2}-\d{2})[^/]*$/.exec(sleutel)?.[1] ?? vanaf
  return { keten: 'Colruyt', bijgewerkt: `${datum}T08:00:00.000Z`, producten: leesColruyt(JSON.parse(await haal(`${bak}/${sleutel}`)) as ColruytRuw[]) }
}

/** Nederlandse prijzen van github.com/supermarkt/checkjebon (MIT): de Belgische site laat scripts niet toe. */
async function ah(): Promise<Prijslijst> {
  const merken = ['aldi', 'colruyt'].flatMap((n) =>
    (JSON.parse(readFileSync(new URL(`../public/data/prijzen-${n}.json`, import.meta.url), 'utf8')) as Bestand).producten.map((p) => p[1]),
  )
  const json = await haal('https://raw.githubusercontent.com/supermarkt/checkjebon/main/data/supermarkets.json')
  return { keten: 'Albert Heijn', bijgewerkt: new Date().toISOString(), producten: leesAh(JSON.parse(json) as CheckjebonWinkel[], merken) }
}

const naam = process.argv[2]
const lijst = await { aldi, colruyt, ah }[naam as 'aldi' | 'colruyt' | 'ah']()
const uitvoer = new URL(`../public/data/prijzen-${naam}.json`, import.meta.url)

// Verandert de bron, dan liever de vorige prijzen houden dan een half lege lijst.
let vorige = 0
try {
  vorige = (JSON.parse(readFileSync(uitvoer, 'utf8')) as Bestand).producten.length
} catch {
  // eerste keer
}
if (lijst.producten.length < Math.max(300, vorige * 0.6)) {
  throw new Error(`Maar ${lijst.producten.length} producten gevonden (vorige keer ${vorige}), bestand niet overschreven`)
}
writeFileSync(uitvoer, pakIn(lijst))
console.log(`Geschreven: ${lijst.producten.length} producten`)
