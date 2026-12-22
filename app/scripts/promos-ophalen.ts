// Haalt de promoties van de winkels op en schrijft ze naar public/data/promos.json.
// Gebruik: npm run promos. De grotere limiet voor headers in dat commando is voor lidl.be, dat er meer dan 16 KB stuurt.
// Draait elke dag in GitHub Actions (zie .github/workflows/promos.yml).
import { readFileSync, writeFileSync } from 'node:fs'
import { leesAldiPromos } from '../src/lib/aldi.ts'
import { vandaag } from '../src/lib/bonnen.ts'
import { gewonePrijzen, leesColruytPromos } from '../src/lib/colruyt.ts'
import { leesLidl } from '../src/lib/lidl.ts'
import type { Bestand } from '../src/lib/prijslijst.ts'
import type { Promo, PromoBestand } from '../src/lib/promos.ts'
import { haal, haalColruyt } from './ophalen.ts'

const data = (naam: string) => new URL(`../public/data/${naam}.json`, import.meta.url)
const nu = vandaag()

/** De promotiepagina zegt niet wat voor product het is, de prijslijst wel. */
function groepenVanAldi(): (id: string) => string {
  const { groepen, producten } = JSON.parse(readFileSync(data('prijzen-aldi'), 'utf8')) as Bestand
  const vanId = new Map(producten.map((p) => [p[0], groepen[p[4]]]))
  return (id) => vanId.get(id) ?? ''
}

/** Hoeveel oude dagbestanden (elk 20 MB) we hoogstens ophalen. */
const MAX_VROEGER = 4

async function colruyt(): Promise<Promo[]> {
  const { producten } = await haalColruyt()
  // De meeste promoties beginnen op dezelfde dagen. Van die dagen zoeken we de prijs ervoor op.
  const keren = new Map<string, number>()
  for (const { begin } of leesColruytPromos(producten, nu)) if (begin) keren.set(begin, (keren.get(begin) ?? 0) + 1)
  const vroeger = new Map<string, Map<string, number>>()
  for (const [begin] of [...keren].sort((a, b) => b[1] - a[1]).slice(0, MAX_VROEGER)) {
    try {
      vroeger.set(begin, gewonePrijzen((await haalColruyt(begin)).producten))
    } catch (e) {
      // Dan kennen we de korting niet, de promotie zelf wel.
      console.error(`Colruyt, prijzen van voor ${begin}: ${e instanceof Error ? e.message : e}`)
    }
  }
  return leesColruytPromos(producten, nu, (id, begin) => vroeger.get(begin)?.get(id))
}

const winkels: Record<string, () => Promise<Promo[]>> = {
  // robots.txt van beide sites laat deze pagina toe.
  Aldi: async () => leesAldiPromos(await haal('https://www.aldi.be/aanbiedingen.html'), nu, groepenVanAldi()),
  Lidl: async () => leesLidl(await haal('https://www.lidl.be/c/nl-BE/aanbiedingen-deze-week/a10082242')),
  Colruyt: colruyt,
}

let bestand: PromoBestand = { winkels: {} }
try {
  bestand = JSON.parse(readFileSync(data('promos'), 'utf8')) as PromoBestand
} catch {
  // eerste keer
}
for (const [keten, lees] of Object.entries(winkels)) {
  try {
    const promos = await lees()
    // Elke winkel heeft altijd promoties. Vinden we er bijna geen, dan is de site veranderd.
    if (promos.length < 5) throw new Error(`maar ${promos.length} promoties gevonden`)
    bestand.winkels[keten] = { bijgewerkt: new Date().toISOString(), promos: promos.sort((a, b) => (a.id < b.id ? -1 : 1)) }
    console.log(`${keten}: ${promos.length} promoties`)
  } catch (e) {
    // De vorige promoties blijven staan; de app toont alleen wat nog niet voorbij is.
    console.error(`${keten} mislukt: ${e instanceof Error ? e.message : e}`)
    process.exitCode = 1
  }
}
const delen = Object.entries(bestand.winkels).map(
  ([keten, w]) => `${JSON.stringify(keten)}:{"bijgewerkt":${JSON.stringify(w.bijgewerkt)},"promos":[\n${w.promos.map((p) => JSON.stringify(p)).join(',\n')}\n]}`,
)
writeFileSync(data('promos'), `{"winkels":{${delen.join(',\n')}}}\n`)
