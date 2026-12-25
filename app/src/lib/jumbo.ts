// Leest de weekfolder van Jumbo België (pdf met echte tekst). Alleen gebruikt door scripts/promos-ophalen.ts en de tests.
import { rond } from './bedrag.ts'
import { merkZoeker } from './checkjebon.ts'
import type { Maat, Product } from './prijslijst.ts'
import type { Promo } from './promos.ts'
import { artikelSleutel, leesInhoud } from './tips.ts'

/** Een stukje tekst op een pagina, met de plaats van de linkeronderhoek. y loopt naar boven. */
export interface FolderTekst {
  tekst: string
  x: number
  y: number
  breed: number
}

/** De folders waar de promotiepagina naar verwijst: die van deze week en soms al die van volgende week. */
export const folderAdressen = (html: string) =>
  [...new Set([...html.matchAll(/href="(https:\/\/www\.jumbo\.com\/dam\/belgie\/[^"]*Folder[^"]*\.pdf)"/gi)].map((m) => m[1]))].sort()

const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const RE_PERIODE = new RegExp(`(\\d{1,2}) ?(${MAANDEN.join('|')})?(?: ?(\\d{4}))? ?t/m ?(?:[a-z]+ )?(\\d{1,2}) ?(${MAANDEN.join('|')}) ?(\\d{4})`, 'i')

/** "Maandag 28 december t/m zondag 3 januari 2027" */
export function leesPeriode(tekst: string): { begin: string; einde: string } | null {
  // De letters staan soms los van elkaar: "z ondag".
  const m = RE_PERIODE.exec(tekst.replace(/\b([a-z]) (?=[a-z]+dag\b)/gi, '$1'))
  if (!m) return null
  const [eindMaand, eindJaar] = [MAANDEN.indexOf(m[5].toLowerCase()), Number(m[6])]
  const beginMaand = m[2] ? MAANDEN.indexOf(m[2].toLowerCase()) : eindMaand
  const beginJaar = m[3] ? Number(m[3]) : beginMaand > eindMaand ? eindJaar - 1 : eindJaar
  const datum = (jaar: number, maand: number, dag: string) => `${jaar}-${String(maand + 1).padStart(2, '0')}-${dag.padStart(2, '0')}`
  return { begin: datum(beginJaar, beginMaand, m[1]), einde: datum(eindJaar, eindMaand, m[4]) }
}

/** Zoveel regels onder "Prijsvoorbeeld" kan de prijs nog staan. */
const MAX_REGELS = 4
const RE_PRIJS = /^(.*?)\s*€\s*([\d.,]+?)(?:\.-)?\s+nu\s+€\s*([\d.,]+?)(?:\.-)?\s+voor\s+(\d+)\b(?:[^€]*€\s*([\d.,]+)\/(kg|l|stuk)\b)?/i
const MATEN: Record<string, Maat> = { kg: 'kg', l: 'l', stuk: 'stuk' }
const bedrag = (s = '') => Number(s.replace(',', '.'))

/** Tekst die op dezelfde hoogte tegen elkaar staat, is één regel. Een andere kolom begint verder. */
function regels(stukken: FolderTekst[]): FolderTekst[] {
  const uit: FolderTekst[] = []
  for (const s of stukken.toSorted((a, b) => b.y - a.y || a.x - b.x)) {
    const links = uit.find((r) => Math.abs(r.y - s.y) < 2 && s.x >= r.x && s.x - (r.x + r.breed) < 8)
    if (!links) uit.push({ ...s })
    else {
      links.tekst += ` ${s.tekst}`
      links.breed = s.x + s.breed - links.x
    }
  }
  return uit
}

/**
 * De folder noemt per promotie één voorbeeld met alle cijfers: "Prijsvoorbeeld: Jumbo rooibos 20 stuks €3.38 nu €2.54
 * voor 2 - €1.27/verpakking". Alleen dat artikel nemen we over, want van de rest kennen we de prijs niet.
 */
export function leesJumboFolder(paginas: FolderTekst[][], merken: string[]): Promo[] {
  const periode = leesPeriode((paginas[0] ?? []).map((s) => s.tekst).join(' '))
  if (!periode) throw new Error('geen periode gevonden op de eerste pagina')
  const merkVan = merkZoeker(['Jumbo', 'Jumbo’s', ...merken])
  const promos = new Map<string, Promo>()
  for (const pagina of paginas) {
    const alle = regels(pagina)
    for (const start of alle) {
      if (!/^Prijsvoorbeeld:/i.test(start.tekst)) continue
      // Recht eronder, ook als de tekst gecentreerd staat.
      const eronder = alle.filter((r) => r.y < start.y - 2 && start.y - r.y < 50 && r.x < start.x + start.breed && r.x + r.breed > start.x).slice(0, MAX_REGELS)
      let tekst = start.tekst.replace(/^Prijsvoorbeeld:\s*/i, '')
      let m = RE_PRIJS.exec(tekst)
      for (const r of eronder) {
        // Na de prijs kan de prijs per kilo nog op de volgende regel staan.
        if (m?.[5] || /^Prijsvoorbeeld:|^\*/i.test(r.tekst)) break
        const verder = RE_PRIJS.exec(`${tekst} ${r.tekst}`)
        if (m && !verder?.[5]) break
        tekst += ` ${r.tekst}`
        m = verder
      }
      if (!m) continue
      const [, naam, oud, nieuw, stuks, perPrijs, perMaat] = m
      const volledig = naam.replace(/([a-z])- (?!en |of )(?=[a-z])/g, '$1')
      const aantal = Number(stuks)
      const [van, prijs] = [bedrag(oud) / aantal, bedrag(nieuw) / aantal]
      // Soms klopt de folder zelf niet: "€3.66 nu €3.99".
      if (!volledig || !(prijs > 0) || !(prijs < van)) continue
      const inhoud = leesInhoud(volledig)
      const zelf = inhoud && { prijs: Math.round((prijs / inhoud.hoeveel) * 1000) / 1000, maat: inhoud.maat }
      // De prijs per stuk van de folder zegt minder dan onze eigen prijs per liter: "6x1,25 l - €0.60/stuk".
      const per: Product['per'] | null = perMaat && (perMaat.toLowerCase() !== 'stuk' || !zelf)
        ? { prijs: bedrag(perPrijs), maat: MATEN[perMaat.toLowerCase()] }
        : zelf
      const merk = merkVan(volledig)
      const id = artikelSleutel(volledig)
      promos.set(id, {
        id, keten: 'Jumbo', merk: merk.replace(/^(Jumbo)[’']s$/, '$1'), naam: volledig.slice(merk.length).trim() || volledig, inhoud: '', groep: '',
        prijs: rond(prijs), per, van: rond(van), label: `-${Math.floor((1 - prijs / van) * 100 + 0.5)}%${aantal > 1 ? ` vanaf ${aantal} stuks` : ''}`,
        ...(aantal > 1 && { aantal }), ...periode,
      })
    }
  }
  return [...promos.values()]
}
