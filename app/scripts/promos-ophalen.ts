// Haalt de promoties van de winkels op en schrijft ze naar public/data/promos.json.
// Gebruik: npm run promos. De grotere limiet voor headers in dat commando is voor lidl.be, dat er meer dan 16 KB stuurt.
// Draait elke dag in GitHub Actions (zie .github/workflows/promos.yml).
import { readFileSync, writeFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { leesAldiPromos } from '../src/lib/aldi.ts'
import { vandaag } from '../src/lib/bonnen.ts'
import { leesColruytPromos } from '../src/lib/colruyt.ts'
import { folderAdressen, leesJumboFolder, type FolderTekst } from '../src/lib/jumbo.ts'
import { leesLidl } from '../src/lib/lidl.ts'
import type { Bestand } from '../src/lib/prijslijst.ts'
import type { Promo, PromoBestand } from '../src/lib/promos.ts'
import { haal, haalBestand, haalColruyt, haalColruytLaag } from './ophalen.ts'

const data = (naam: string) => new URL(`../public/data/${naam}.json`, import.meta.url)
const nu = vandaag()
type Winkel = PromoBestand['winkels'][string]

/** De promotiepagina zegt niet wat voor product het is, de prijslijst wel. */
function groepenVanAldi(): (id: string) => string {
  const { groepen, producten } = JSON.parse(readFileSync(data('prijzen-aldi'), 'utf8')) as Bestand
  const vanId = new Map(producten.map((p) => [p[0], groepen[p[4]]]))
  return (id) => vanId.get(id) ?? ''
}

/** De folders op jumbo.com/nl-be. Ze zijn groot, dus een folder die we al lazen, halen we niet opnieuw op. */
async function jumbo(vorige?: Winkel): Promise<Omit<Winkel, 'bijgewerkt'>> {
  const adressen = folderAdressen(await haal('https://www.jumbo.com/nl-be/aanbiedingen'))
  if (adressen.length === 0) throw new Error('geen folder gevonden')
  if (vorige?.bron === adressen.join(' ')) return vorige
  const merken = ['aldi', 'colruyt'].flatMap((n) => (JSON.parse(readFileSync(data(`prijzen-${n}`), 'utf8')) as Bestand).producten.map((p) => p[1]))
  const gelezen: string[] = []
  const promos = new Map<string, Promo>()
  for (const adres of adressen) {
    try {
      const pdf = await getDocument({ data: await haalBestand(adres), useSystemFonts: true, verbosity: 0 }).promise
      const paginas: FolderTekst[][] = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const { items } = await (await pdf.getPage(i)).getTextContent()
        paginas.push(items.flatMap((t) => ('str' in t && t.str.trim() ? [{ tekst: t.str.trim(), x: t.transform[4] as number, y: t.transform[5] as number, breed: t.width }] : [])))
      }
      for (const p of leesJumboFolder(paginas, merken)) promos.set(`${p.id}:${p.begin}`, p)
      gelezen.push(adres)
    } catch (e) {
      // De folder van deze of die van volgende week alleen is ook al goed. Morgen proberen we het opnieuw.
      console.error(`Jumbo, ${adres}: ${e instanceof Error ? e.message : e}`)
    }
  }
  return { promos: [...promos.values()], bron: gelezen.join(' ') }
}

const winkels: Record<string, (vorige?: Winkel) => Promise<Promo[] | Omit<Winkel, 'bijgewerkt'>>> = {
  // robots.txt van beide sites laat deze pagina toe.
  Aldi: async () => leesAldiPromos(await haal('https://www.aldi.be/aanbiedingen.html'), nu, groepenVanAldi()),
  Lidl: async () => leesLidl(await haal('https://www.lidl.be/c/nl-BE/aanbiedingen-deze-week/a10082242')),
  Colruyt: async (vorige) => {
    const [{ producten }, laag] = await Promise.all([haalColruyt(), haalColruytLaag()])
    return leesColruytPromos(producten, nu, laag, vorige?.promos)
  },
  Jumbo: jumbo,
}

let bestand: PromoBestand = { winkels: {} }
try {
  bestand = JSON.parse(readFileSync(data('promos'), 'utf8')) as PromoBestand
} catch {
  // eerste keer
}
for (const [keten, lees] of Object.entries(winkels)) {
  try {
    const uit = await lees(bestand.winkels[keten])
    const { promos, bron } = Array.isArray(uit) ? { promos: uit } : uit
    // Elke winkel heeft altijd promoties. Vinden we er bijna geen, dan is de site veranderd.
    if (promos.length < 5) throw new Error(`maar ${promos.length} promoties gevonden`)
    bestand.winkels[keten] = { bijgewerkt: new Date().toISOString(), ...(bron && { bron }), promos: promos.sort((a, b) => (a.id < b.id ? -1 : 1)) }
    console.log(`${keten}: ${promos.length} promoties`)
  } catch (e) {
    // De vorige promoties blijven staan; de app toont alleen wat nog niet voorbij is.
    console.error(`${keten} mislukt: ${e instanceof Error ? e.message : e}`)
    process.exitCode = 1
  }
}
const delen = Object.entries(bestand.winkels).map(
  ([keten, w]) => `${JSON.stringify(keten)}:{"bijgewerkt":${JSON.stringify(w.bijgewerkt)}${w.bron ? `,"bron":${JSON.stringify(w.bron)}` : ''},"promos":[\n${w.promos.map((p) => JSON.stringify(p)).join(',\n')}\n]}`,
)
writeFileSync(data('promos'), `{"winkels":{${delen.join(',\n')}}}\n`)
