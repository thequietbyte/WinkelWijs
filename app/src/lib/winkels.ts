import type { Plaats } from '../data/regios'
import { haalGegevens } from './toestel.ts'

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

export const KETENS = [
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

interface NominatimResultaat {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name?: string
  type?: string
  address?: Record<string, string>
  extratags?: Record<string, string> | null
}

/** Afstand in meter tussen twee punten (haversine). */
export function afstand(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

export function bouwNominatimUrl(plaats: Plaats): string {
  const dLat = plaats.straal / 111_320
  const dLon = plaats.straal / (111_320 * Math.cos((plaats.lat * Math.PI) / 180))
  const viewbox = [plaats.lon - dLon, plaats.lat + dLat, plaats.lon + dLon, plaats.lat - dLat].join(',')
  const params = new URLSearchParams({
    q: '[supermarket]',
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
    limit: '50',
    bounded: '1',
    viewbox,
    'accept-language': 'nl',
  })
  return `https://nominatim.openstreetmap.org/search?${params}`
}

export function nominatimNaarWinkel(r: NominatimResultaat, plaats: Plaats): Winkel | null {
  const lat = Number(r.lat)
  const lon = Number(r.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (afstand(plaats.lat, plaats.lon, lat, lon) > plaats.straal) return null
  const a = r.address ?? {}
  const tags: Record<string, string> = {
    ...(r.extratags ?? {}),
    ...(r.name ? { name: r.name } : {}),
    'addr:street': a.road ?? '',
    'addr:housenumber': a.house_number ?? '',
    'addr:postcode': a.postcode ?? '',
    'addr:city': a.town ?? a.city ?? a.village ?? a.municipality ?? '',
  }
  return osmNaarWinkel({ type: r.osm_type, id: r.osm_id, lat, lon, tags }, plaats.id)
}

export function bouwQuery(plaats: Plaats): string {
  const rond = `(around:${plaats.straal},${plaats.lat},${plaats.lon})`
  return `[out:json][timeout:60];(node["shop"="supermarket"]${rond};way["shop"="supermarket"]${rond};);out center tags;`
}

export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

const sorteer = (w: Winkel[]) => w.sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))

/**
 * Vraagt de winkels rechtstreeks op bij OpenStreetMap: eerst via Nominatim,
 * daarna via de Overpass-servers als reserve.
 */
export async function haalWinkelsLive(
  plaats: Plaats,
  signal?: AbortSignal,
  doeFetch: typeof fetch = fetch,
  headers?: Record<string, string>,
): Promise<Winkel[]> {
  let laatsteFout: unknown = null
  try {
    const antwoord = await doeFetch(bouwNominatimUrl(plaats), { signal, headers })
    if (!antwoord.ok) throw new Error(`Nominatim status ${antwoord.status}`)
    const json = (await antwoord.json()) as NominatimResultaat[]
    return sorteer(
      ontdubbel(json.map((r) => nominatimNaarWinkel(r, plaats)).filter((w): w is Winkel => w !== null)),
    )
  } catch (e) {
    if (signal?.aborted) throw e
    laatsteFout = e
  }
  for (const server of OVERPASS_SERVERS) {
    try {
      const antwoord = await doeFetch(server, {
        method: 'POST',
        body: new URLSearchParams({ data: bouwQuery(plaats) }),
        signal,
        headers,
      })
      if (!antwoord.ok) throw new Error(`Overpass status ${antwoord.status}`)
      const json = (await antwoord.json()) as { elements: OsmElement[] }
      return json.elements
        .map((el) => osmNaarWinkel(el, plaats.id))
        .filter((w): w is Winkel => w !== null)
        .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))
    } catch (e) {
      if (signal?.aborted) throw e
      laatsteFout = e
    }
  }
  throw new Error(`Winkels ophalen mislukt (${laatsteFout instanceof Error ? laatsteFout.message : 'onbekend'})`)
}

export interface WinkelBestand {
  bijgewerkt: string
  winkels: Winkel[]
}

/**
 * Haalt winkels uit het vooraf opgehaalde bestand (/data/winkels.json, bijgewerkt door een GitHub Action).
 * Alleen voor plaatsen die daar (nog) niet in staan, wordt OpenStreetMap live gevraagd.
 */
export async function haalWinkels(
  plaatsen: Plaats[],
  signal?: AbortSignal,
  doeFetch: typeof fetch = fetch,
  haalBestand: (pad: string, opties: { signal?: AbortSignal }) => Promise<Response> = doeFetch === fetch ? haalGegevens : doeFetch,
): Promise<Winkel[]> {
  let bestand: WinkelBestand | null = null
  try {
    const r = await haalBestand('/data/winkels.json', { signal })
    if (r.ok) bestand = (await r.json()) as WinkelBestand
  } catch (e) {
    if (signal?.aborted) throw e
  }
  const gekend = new Set(bestand?.winkels.map((w) => w.plaatsId))
  const uitBestand = (bestand?.winkels ?? []).filter((w) => plaatsen.some((p) => p.id === w.plaatsId))
  const ontbrekend = plaatsen.filter((p) => !gekend.has(p.id))
  const live = await Promise.all(ontbrekend.map((p) => haalWinkelsLive(p, signal, doeFetch)))
  return ontdubbel([...uitBestand, ...live.flat()]).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))
}

/** Voegt winkels uit meerdere plaatsen samen zonder dubbels. */
export function ontdubbel(winkels: Winkel[]): Winkel[] {
  return [...new Map(winkels.map((w) => [w.id, w])).values()]
}
