// Haalt het assortiment met prijzen van aldi.be op en schrijft het naar public/data/aldi.json.
// Draait wekelijks in GitHub Actions (zie .github/workflows/aldi.yml). robots.txt laat deze pagina's toe;
// we lezen ze traag, één per keer.
// Gebruik: node scripts/aldi-ophalen.ts
import { readFileSync, writeFileSync } from 'node:fs'
import { leesGroepen, leesTegels, type AldiProduct } from '../src/lib/aldi.ts'

const SITE = 'https://www.aldi.be'
const uitvoer = new URL('../public/data/aldi.json', import.meta.url)
const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function haal(pad: string): Promise<string> {
  for (let poging = 1; ; poging++) {
    try {
      const r = await fetch(SITE + pad, {
        headers: { 'User-Agent': 'WinkelWijs-prijzen-script/1.0' },
        signal: AbortSignal.timeout(30_000),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (poging >= 3) throw new Error(`${pad}: ${e instanceof Error ? e.message : e}`)
      await wacht(poging * 10_000)
    }
  }
}

// Sommige categorieën staan niet op de overzichtspagina, maar wel in het menu van een andere categorie.
const groepen = new Set(leesGroepen(await haal('/producten.html')))
const producten = new Map<string, AldiProduct>()
for (const groep of groepen) {
  await wacht(1500)
  const html = await haal(`/producten/${groep}.html`)
  // Een Set die tijdens de lus groeit, wordt helemaal afgelopen.
  for (const g of leesGroepen(html)) groepen.add(g)
  const gevonden = leesTegels(html, groep)
  console.log(`${groep}: ${gevonden.length}`)
  // Een product dat in twee categorieën staat, hoort bij de eerste.
  for (const p of gevonden) if (!producten.has(p.pad)) producten.set(p.pad, p)
}

// Verandert Aldi zijn site, dan liever de prijzen van vorige week houden dan een half lege lijst.
let vorige = 0
try {
  vorige = (JSON.parse(readFileSync(uitvoer, 'utf8')) as { producten: unknown[] }).producten.length
} catch {
  // eerste keer
}
if (producten.size < Math.max(300, vorige * 0.6)) {
  throw new Error(`Maar ${producten.size} producten gevonden (vorige keer ${vorige}), bestand niet overschreven`)
}

const regels = [...producten.values()].sort((a, b) => a.pad.localeCompare(b.pad)).map((p) => JSON.stringify(p))
writeFileSync(uitvoer, `{"bijgewerkt":"${new Date().toISOString()}","producten":[\n${regels.join(',\n')}\n]}\n`)
console.log(`Geschreven: ${producten.size} producten`)
