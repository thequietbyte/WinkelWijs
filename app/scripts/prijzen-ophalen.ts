// Haalt prijslijsten op en schrijft ze naar public/data/prijzen-<winkel>.json.
// Draait wekelijks in GitHub Actions (zie .github/workflows/prijzen.yml).
// Gebruik: node scripts/prijzen-ophalen.ts aldi|colruyt|ah|jumbo
import { readFileSync, writeFileSync } from 'node:fs'
import { leesGroepen, leesTegels } from '../src/lib/aldi.ts'
import { leesCheckjebon, type CheckjebonWinkel } from '../src/lib/checkjebon.ts'
import { leesColruyt } from '../src/lib/colruyt.ts'
import { pakIn, type Bestand, type Prijslijst, type Product } from '../src/lib/prijslijst.ts'
import { haal, haalColruyt, wacht } from './ophalen.ts'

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

async function colruyt(): Promise<Prijslijst> {
  const { datum, producten } = await haalColruyt()
  return { keten: 'Colruyt', bijgewerkt: `${datum}T08:00:00.000Z`, producten: leesColruyt(producten) }
}

/** Nederlandse prijzen van github.com/supermarkt/checkjebon (MIT): Belgische prijzen van deze winkels zijn niet te lezen. */
async function nederlands(winkel: 'ah' | 'jumbo', keten: string): Promise<Prijslijst> {
  const merken = ['aldi', 'colruyt'].flatMap((n) =>
    (JSON.parse(readFileSync(new URL(`../public/data/prijzen-${n}.json`, import.meta.url), 'utf8')) as Bestand).producten.map((p) => p[1]),
  )
  const json = await haal('https://raw.githubusercontent.com/supermarkt/checkjebon/main/data/supermarkets.json')
  return { keten, bijgewerkt: new Date().toISOString(), producten: leesCheckjebon(JSON.parse(json) as CheckjebonWinkel[], winkel, merken) }
}

const bronnen = { aldi, colruyt, ah: () => nederlands('ah', 'Albert Heijn'), jumbo: () => nederlands('jumbo', 'Jumbo') }
const naam = process.argv[2]
const lijst = await bronnen[naam as keyof typeof bronnen]()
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
