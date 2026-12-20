import type { Plaats } from '../data/regios'

export interface Winkel {
  /** bv. node/123456 (OpenStreetMap) */
  id: string
  naam: string
  keten: string | null
  adres: string
  lat: number
  lon: number
  plaatsId: string
}

const KETENS = [
  'Colruyt', 'Aldi', 'Albert Heijn', 'Delhaize', 'Lidl', 'Carrefour', 'Okay',
  'Spar', 'Intermarché', 'Jumbo', 'Cora', 'Match', 'Smatch', 'Bio-Planet', 'Prik & Tik',
]

interface OsmElement {
  type: string
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

export function bepaalKeten(tags: Record<string, string>): string | null {
  const tekst = `${tags.brand ?? ''} ${tags.name ?? ''} ${tags.operator ?? ''}`.toLowerCase()
  return KETENS.find((k) => tekst.includes(k.toLowerCase())) ?? null
}

export function osmNaarWinkel(el: OsmElement, plaatsId: string): Winkel | null {
  const tags = el.tags ?? {}
  const lat = el.lat ?? el.center?.lat
  const lon = el.lon ?? el.center?.lon
  if (lat === undefined || lon === undefined) return null
  const keten = bepaalKeten(tags)
  const naam = tags.name ?? tags.brand ?? keten
  if (!naam) return null
  const straat = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ')
  const gemeente = [tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' ')
  return {
    id: `${el.type}/${el.id}`,
    naam,
    keten,
    adres: [straat, gemeente].filter(Boolean).join(', '),
    lat,
    lon,
    plaatsId,
  }
}

export function bouwQuery(plaats: Plaats): string {
  const rond = `(around:${plaats.straal},${plaats.lat},${plaats.lon})`
  return `[out:json][timeout:25];(node["shop"="supermarket"]${rond};way["shop"="supermarket"]${rond};);out center tags;`
}

const OVERPASS = 'https://overpass-api.de/api/interpreter'

export async function haalWinkels(plaats: Plaats, signal?: AbortSignal): Promise<Winkel[]> {
  const antwoord = await fetch(OVERPASS, {
    method: 'POST',
    body: new URLSearchParams({ data: bouwQuery(plaats) }),
    signal,
  })
  if (!antwoord.ok) throw new Error(`Winkels ophalen mislukt (${antwoord.status})`)
  const json = (await antwoord.json()) as { elements: OsmElement[] }
  return json.elements
    .map((el) => osmNaarWinkel(el, plaats.id))
    .filter((w): w is Winkel => w !== null)
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))
}

/** Voegt winkels uit meerdere plaatsen samen zonder dubbels. */
export function ontdubbel(winkels: Winkel[]): Winkel[] {
  return [...new Map(winkels.map((w) => [w.id, w])).values()]
}
