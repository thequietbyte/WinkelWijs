import { rond } from './bedrag.ts'
import type { Winkel } from './winkels'

export type Eenheid = 'stuk' | 'kg'

export interface BonRegel {
  naam: string
  aantal: number
  eenheid: Eenheid
  /** prijs per stuk of per kg; negatief bij korting */
  prijs: number
  /** artikelnummer op de bon van Colruyt; hetzelfde als in de prijslijst */
  nr?: string
}

/** Naam en adres worden mee bewaard, zodat oude bonnen kloppen ook als een winkel later verdwijnt. */
export type BonWinkel = Pick<Winkel, 'id' | 'naam' | 'keten' | 'adres'>

export interface Bon {
  id: string
  winkel: BonWinkel
  /** JJJJ-MM-DD */
  datum: string
  regels: BonRegel[]
}

const SLEUTEL = 'winkelwijs.bonnen.v1'

export function laadBonnen(opslag: Pick<Storage, 'getItem'> = localStorage): Bon[] {
  try {
    const ruw = opslag.getItem(SLEUTEL)
    const bonnen: unknown = ruw ? JSON.parse(ruw) : []
    return Array.isArray(bonnen) ? (bonnen as Bon[]) : []
  } catch {
    return []
  }
}

/** Gooit een fout als de opslag van het toestel vol of geblokkeerd is. */
export function bewaarBonnen(bonnen: Bon[], opslag: Pick<Storage, 'setItem'> = localStorage): void {
  opslag.setItem(SLEUTEL, JSON.stringify(bonnen))
}

export const regelTotaal = (r: Pick<BonRegel, 'aantal' | 'prijs'>) => rond(r.aantal * r.prijs)
export const bonTotaal = (b: Pick<Bon, 'regels'>) => rond(b.regels.reduce((s, r) => s + regelTotaal(r), 0))
export const optellen = (bonnen: Bon[]) => rond(bonnen.reduce((s, b) => s + bonTotaal(b), 0))

/** Zoekt een bewaarde bon met dezelfde winkel, datum en hetzelfde totaal: waarschijnlijk dezelfde bon. */
export const zoekDubbel = (bonnen: Bon[], b: { id: string | null; winkelId: string; datum: string; totaal: number }) =>
  bonnen.find((x) => x.id !== b.id && x.winkel.id === b.winkelId && x.datum === b.datum && bonTotaal(x) === b.totaal)

/** JJJJ-MM */
export const maandVan = (datum: string) => datum.slice(0, 7)

export function vandaag(nu = new Date()): string {
  const twee = (n: number) => String(n).padStart(2, '0')
  return `${nu.getFullYear()}-${twee(nu.getMonth() + 1)}-${twee(nu.getDate())}`
}

export function schuifMaand(maand: string, stap: number): string {
  const [j, m] = maand.split('-').map(Number)
  const n = j * 12 + (m - 1) + stap
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}

/** Zoals Map.groupBy, maar dat kennen oudere telefoons nog niet. */
function groepeer<T>(lijst: T[], sleutel: (item: T) => string): Map<string, T[]> {
  const groepen = new Map<string, T[]>()
  for (const item of lijst) {
    const k = sleutel(item)
    const groep = groepen.get(k)
    if (groep) groep.push(item)
    else groepen.set(k, [item])
  }
  return groepen
}

export interface WinkelTotaal {
  winkel: BonWinkel
  aantal: number
  totaal: number
}

/** Bonnen van een maand (JJJJ-MM) of een jaar (JJJJ). */
export const inPeriode = (bonnen: Bon[], periode: string) => bonnen.filter((b) => b.datum.startsWith(`${periode}-`))

/** Uitgaven van één maand of jaar per winkel, hoogste bedrag eerst. */
export function perWinkel(bonnen: Bon[], periode: string): WinkelTotaal[] {
  const groepen = groepeer(
    inPeriode(bonnen, periode),
    (b) => b.winkel.id,
  )
  return [...groepen.values()]
    .map((bs) => ({ winkel: bs[0].winkel, aantal: bs.length, totaal: optellen(bs) }))
    .sort((a, b) => b.totaal - a.totaal)
}

export interface MaandTotaal {
  maand: string
  totaal: number
}

/** Totaal per maand van een jaar, vanaf de eerste bon ooit tot en met `dezeMaand`. Maanden zonder bonnen ertussen staan op 0. */
export function perMaand(bonnen: Bon[], jaar: string, dezeMaand: string): MaandTotaal[] {
  const eerste = bonnen.reduce((m, b) => (maandVan(b.datum) < m ? maandVan(b.datum) : m), dezeMaand)
  return Array.from({ length: 12 }, (_, i) => `${jaar}-${String(i + 1).padStart(2, '0')}`)
    .filter((m) => m >= eerste && m <= dezeMaand)
    .map((maand) => ({ maand, totaal: optellen(inPeriode(bonnen, maand)) }))
}

/** Gemiddelde van de afgelopen maanden; de lopende maand telt niet mee. null als er nog geen twee zijn. */
export function gemiddeldePerMaand(maanden: MaandTotaal[], dezeMaand: string): number | null {
  const vol = maanden.filter((m) => m.maand < dezeMaand)
  return vol.length < 2 ? null : rond(vol.reduce((s, m) => s + m.totaal, 0) / vol.length)
}

export interface MaandGroep {
  maand: string
  bonnen: Bon[]
  totaal: number
}

/** Alle bonnen van één winkel, per maand, nieuwste eerst. */
export function bonnenPerMaand(bonnen: Bon[], winkelId: string): MaandGroep[] {
  const eigen = bonnen.filter((b) => b.winkel.id === winkelId).sort((a, b) => b.datum.localeCompare(a.datum))
  return [...groepeer(eigen, (b) => maandVan(b.datum))].map(([maand, bs]) => ({
    maand,
    bonnen: bs,
    totaal: optellen(bs),
  }))
}

const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const opDatum = (datum: string, opties: Intl.DateTimeFormatOptions) =>
  hoofdletter(new Date(`${datum}T12:00:00`).toLocaleDateString('nl-BE', opties))

export const dagTekst = (datum: string) => opDatum(datum, { weekday: 'long', day: 'numeric', month: 'long' })
export const datumTekst = (datum: string) =>
  opDatum(datum, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const maandTekst = (maand: string) => opDatum(`${maand}-01`, { month: 'long', year: 'numeric' })
export const maandNaam = (maand: string) => opDatum(`${maand}-01`, { month: 'long' })
export const aantalBonnen = (n: number) => `${n} ${n === 1 ? 'bon' : 'bonnen'}`
