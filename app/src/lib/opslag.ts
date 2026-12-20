export interface Instellingen {
  plaatsIds: string[]
  hoofdWinkelId: string | null
  extraWinkelIds: string[]
}

export const STANDAARD: Instellingen = {
  plaatsIds: [],
  hoofdWinkelId: null,
  extraWinkelIds: [],
}

const SLEUTEL = 'winkelwijs.instellingen.v1'

export function laad(opslag: Pick<Storage, 'getItem'> = localStorage): Instellingen {
  try {
    const ruw = opslag.getItem(SLEUTEL)
    return ruw ? { ...STANDAARD, ...(JSON.parse(ruw) as Partial<Instellingen>) } : STANDAARD
  } catch {
    return STANDAARD
  }
}

export function bewaar(i: Instellingen, opslag: Pick<Storage, 'setItem'> = localStorage): void {
  opslag.setItem(SLEUTEL, JSON.stringify(i))
}
