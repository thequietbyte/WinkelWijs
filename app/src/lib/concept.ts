import { alsInvoer, leesGetal } from './bedrag'
import type { GelezenBon } from './bonlezer'
import type { Bon, BonRegel, BonWinkel, Eenheid } from './bonnen'

/** Eén regel zoals die in het formulier staat: tekst, want iemand is nog aan het typen. */
export interface ConceptRegel {
  sleutel: number
  naam: string
  aantal: string
  eenheid: Eenheid
  prijs: string
  twijfel: boolean
  nr?: string
}

/** Een bon die nog nagekeken wordt. */
export interface Concept {
  id: number
  /** gevuld als een bewaarde bon aangepast wordt */
  bonId: string | null
  /** winkel van de bewaarde bon; blijft kiesbaar ook als die niet meer in de lijst staat */
  winkel: BonWinkel | null
  winkelId: string
  datum: string
  regels: ConceptRegel[]
  totaalOpBon: number | null
  /** wat op een gelezen bon over de winkel staat; de winkel zelf kiezen we pas op het scherm, want de lijst kan nog laden */
  herken: { tekst: string; keten: string | null } | null
  bron: 'gelezen' | 'zelf' | 'bewaard'
}

let teller = 0
export const legeRegel = (): ConceptRegel => ({
  sleutel: ++teller,
  naam: '',
  aantal: '1',
  eenheid: 'stuk',
  prijs: '',
  twijfel: false,
})

const naarConcept = (r: BonRegel & { twijfel?: boolean }): ConceptRegel => ({
  sleutel: ++teller,
  naam: r.naam,
  aantal: alsInvoer(r.aantal, 0),
  eenheid: r.eenheid,
  prijs: alsInvoer(r.prijs),
  twijfel: r.twijfel ?? false,
  ...(r.nr && { nr: r.nr }),
})

export const leegConcept = (winkelId: string, datum: string): Concept => ({
  id: ++teller,
  bonId: null,
  winkel: null,
  winkelId,
  datum,
  regels: [legeRegel()],
  totaalOpBon: null,
  herken: null,
  bron: 'zelf',
})

export const conceptVanLezing = (g: GelezenBon, tekst: string, vandaag: string): Concept => ({
  ...leegConcept('', g.datum ?? vandaag),
  herken: { tekst, keten: g.keten },
  regels: g.regels.length > 0 ? g.regels.map(naarConcept) : [legeRegel()],
  totaalOpBon: g.totaal,
  bron: 'gelezen',
})

export const conceptVanBon = (b: Bon): Concept => ({
  id: ++teller,
  bonId: b.id,
  winkel: b.winkel,
  winkelId: b.winkel.id,
  datum: b.datum,
  regels: b.regels.map(naarConcept),
  totaalOpBon: null,
  herken: null,
  bron: 'bewaard',
})

export const isLeeg = (r: ConceptRegel) => r.naam.trim() === '' && r.prijs.trim() === ''

/** Geeft null als er nog iets ontbreekt of geen getal is. */
export function leesRegel(r: ConceptRegel): BonRegel | null {
  const aantal = leesGetal(r.aantal)
  const prijs = leesGetal(r.prijs)
  const naam = r.naam.trim()
  if (!naam || aantal === null || aantal <= 0 || prijs === null) return null
  return { naam, aantal, eenheid: r.eenheid, prijs, ...(r.nr && { nr: r.nr }) }
}
