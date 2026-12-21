// Gegevensgedreven lijst van provincies en plaatsen staat in regios.json.
// Een nieuwe plaats toevoegen = één object toevoegen in dat bestand.
// De GitHub Action "Winkels bijwerken" haalt daarna automatisch de winkels op.
import data from './regios.json'

export interface Plaats {
  id: string
  naam: string
  lat: number
  lon: number
  /** zoekstraal in meter voor winkels rond het centrum */
  straal: number
}

export interface Provincie {
  id: string
  naam: string
  plaatsen: Plaats[]
}

export const PROVINCIES: Provincie[] = data.provincies

export const ALLE_PLAATSEN: Plaats[] = PROVINCIES.flatMap((p) => p.plaatsen)

export function zoekPlaats(id: string): Plaats | undefined {
  return ALLE_PLAATSEN.find((p) => p.id === id)
}
