// Gegevensgedreven lijst van provincies en gemeenten.
// Een nieuwe plaats toevoegen = één object toevoegen, geen andere code aanpassen.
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

export const PROVINCIES: Provincie[] = [
  {
    id: 'limburg',
    naam: 'Limburg',
    plaatsen: [
      { id: 'beringen', naam: 'Beringen', lat: 51.0486, lon: 5.2262, straal: 3500 },
      { id: 'paal', naam: 'Paal', lat: 51.0333, lon: 5.1833, straal: 3000 },
    ],
  },
]

export const ALLE_PLAATSEN: Plaats[] = PROVINCIES.flatMap((p) => p.plaatsen)

export function zoekPlaats(id: string): Plaats | undefined {
  return ALLE_PLAATSEN.find((p) => p.id === id)
}
