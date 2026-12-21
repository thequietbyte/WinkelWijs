// Haalt de supermarkten voor alle plaatsen uit regios.json op bij OpenStreetMap
// en schrijft ze naar public/data/winkels.json. Draait in GitHub Actions (zie .github/workflows/winkels.yml).
// Gebruik: node scripts/winkels-ophalen.ts   (Node 22.18+ voert TypeScript rechtstreeks uit)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { haalWinkelsLive, type Winkel } from '../src/lib/winkels.ts'

const regios = JSON.parse(readFileSync(new URL('../src/data/regios.json', import.meta.url), 'utf8')) as {
  provincies: { plaatsen: { id: string; naam: string; lat: number; lon: number; straal: number }[] }[]
}
const plaatsen = regios.provincies.flatMap((p) => p.plaatsen)
const uitvoer = new URL('../public/data/winkels.json', import.meta.url)

const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** De gratis Overpass-servers zijn soms overbelast (504/429): een paar keer opnieuw proberen. */
async function metHerkansing(plaats: (typeof plaatsen)[number]): Promise<Winkel[]> {
  for (let poging = 1; ; poging++) {
    try {
      return await haalWinkelsLive(plaats, undefined, fetch, { 'User-Agent': 'WinkelWijs-winkels-script/1.0' })
    } catch (e) {
      if (poging >= 5) throw e
      console.log(`${plaats.naam}: poging ${poging} mislukt (${e instanceof Error ? e.message : e}), opnieuw over ${poging * 30}s`)
      await wacht(poging * 30_000)
    }
  }
}

const alle: Winkel[] = []
for (const plaats of plaatsen) {
  const winkels = await metHerkansing(plaats)
  console.log(`${plaats.naam}: ${winkels.length} winkels`)
  alle.push(...winkels)
  await wacht(2000) // Nominatim staat max. 1 verzoek per seconde toe
}
if (alle.length === 0) throw new Error('Geen enkele winkel gevonden, bestand niet overschreven')

mkdirSync(new URL('.', uitvoer), { recursive: true })
writeFileSync(uitvoer, JSON.stringify({ bijgewerkt: new Date().toISOString(), winkels: alle }, null, 2) + '\n')
console.log(`Geschreven: ${alle.length} winkels`)
