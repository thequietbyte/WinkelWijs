// Haalt de supermarkten voor alle plaatsen uit regios.json op bij OpenStreetMap
// en schrijft ze naar public/data/winkels.json. Draait in GitHub Actions (zie .github/workflows/winkels.yml).
// Gebruik: node scripts/winkels-ophalen.ts   (Node 22.18+ voert TypeScript rechtstreeks uit)
import { readFileSync, writeFileSync } from 'node:fs'
import { haalWinkelsLive, type Winkel } from '../src/lib/winkels.ts'

const regios = JSON.parse(readFileSync(new URL('../src/data/regios.json', import.meta.url), 'utf8')) as {
  provincies: { plaatsen: { id: string; naam: string; lat: number; lon: number; straal: number }[] }[]
}
const plaatsen = regios.provincies.flatMap((p) => p.plaatsen)
const uitvoer = new URL('../public/data/winkels.json', import.meta.url)

const alle: Winkel[] = []
for (const plaats of plaatsen) {
  const winkels = await haalWinkelsLive(plaats)
  console.log(`${plaats.naam}: ${winkels.length} winkels`)
  alle.push(...winkels)
  await new Promise((r) => setTimeout(r, 2000)) // vriendelijk voor de gratis Overpass-servers
}
if (alle.length === 0) throw new Error('Geen enkele winkel gevonden, bestand niet overschreven')

writeFileSync(uitvoer, JSON.stringify({ bijgewerkt: new Date().toISOString(), winkels: alle }, null, 2) + '\n')
console.log(`Geschreven: ${alle.length} winkels`)
