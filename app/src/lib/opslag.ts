import type { Winkel } from './winkels'

export interface Instellingen {
  plaatsIds: string[]
  hoofdWinkelId: string | null
  extraWinkelIds: string[]
  /** per winkel of zijn bonnen meetellen bij Besparen en Promo's; zie `teltMee` */
  meetellen: Record<string, boolean>
}

export const STANDAARD: Instellingen = {
  plaatsIds: [],
  hoofdWinkelId: null,
  extraWinkelIds: [],
  meetellen: {},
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

/**
 * Haalt winkels weg uit plaatsen die niet meer gekozen zijn. Valt de hoofdwinkel weg,
 * dan wordt de eerste andere winkel de hoofdwinkel (of null als er geen over is).
 */
export function zonderPlaatsen(i: Instellingen, winkels: Pick<Winkel, 'id' | 'plaatsId'>[]): Instellingen {
  const weg = new Set(winkels.filter((w) => !i.plaatsIds.includes(w.plaatsId)).map((w) => w.id))
  const [hoofdWinkelId = null, ...extraWinkelIds] = [i.hoofdWinkelId, ...i.extraWinkelIds].filter(
    (id) => id !== null && !weg.has(id),
  )
  return { ...i, hoofdWinkelId, extraWinkelIds: extraWinkelIds.filter((id) => id !== null) }
}
