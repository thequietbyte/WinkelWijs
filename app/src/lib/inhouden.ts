// Artikelen waarvan de bon niet zegt hoeveel erin zit ("Tomaten"). We vragen het één keer en onthouden het antwoord op het toestel.
import { leesInhoud, type Aankoop, type Inhoud, type Inhouden } from './tips.ts'

const SLEUTEL = 'winkelwijs.inhouden.v1'

export const MATEN = ['g', 'kg', 'ml', 'l', 'stuks'] as const

/** null als het geen bruikbaar getal is */
export function maakInhoud(getal: number | null, maat: string): Inhoud | null {
  return getal !== null && getal > 0 ? leesInhoud(`${getal} ${maat}`) : null
}

export function laadInhouden(opslag: Pick<Storage, 'getItem'> = localStorage): Inhouden {
  try {
    const gelezen: unknown = JSON.parse(opslag.getItem(SLEUTEL) ?? '{}')
    return gelezen && typeof gelezen === 'object' && !Array.isArray(gelezen) ? (gelezen as Inhouden) : {}
  } catch {
    return {}
  }
}

export function bewaarInhouden(i: Inhouden, opslag: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    opslag.setItem(SLEUTEL, JSON.stringify(i))
  } catch {
    // Opslag vol of geblokkeerd: het antwoord geldt dan alleen zolang de app open is.
  }
}

/** Artikelen waarvan we de inhoud nog moeten vragen, laatst gekochte eerst. Met null antwoordde iemand "overslaan". */
export const zonderInhoud = (aankopen: Aankoop[], inhouden: Inhouden): Aankoop[] =>
  aankopen.filter((a) => a.per.maat === 'verpakking' && !(a.sleutel in inhouden)).sort((a, b) => b.datum.localeCompare(a.datum))
