// Winkels die geen supermarkt uit de lijst zijn, zoals IKEA. Ze tellen mee in de uitgaven, maar standaard niet bij Besparen en Promo's.
import type { Bon, BonWinkel } from './bonnen'

const VOOR = 'andere:'
export const isAndere = (winkelId: string) => winkelId.startsWith(VOOR)

const sleutel = (naam: string) => naam.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** null zolang er geen bruikbare naam staat. Dezelfde naam geeft altijd dezelfde winkel. */
export function andereWinkel(naam: string): BonWinkel | null {
  const net = naam.replace(/\s+/g, ' ').trim()
  return sleutel(net) ? { id: VOOR + sleutel(net), naam: net, keten: null, adres: '' } : null
}

/** Andere winkels van bewaarde bonnen, elk één keer. */
export const andereWinkels = (bonnen: Bon[]): BonWinkel[] =>
  [...new Map(bonnen.filter((b) => isAndere(b.winkel.id)).map((b) => [b.winkel.id, b.winkel])).values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))

const BEKEND = ['IKEA', 'Action', 'Kruidvat', 'HEMA', 'Brico', 'Gamma', 'Hubo', 'Zeeman', 'Decathlon', 'MediaMarkt', 'Krëfel', 'Vanden Borre', 'Medi-Market', 'Dreamland', 'Kwantum', 'Leen Bakker', 'JYSK', 'AVEVE', 'Tom&Co']

/** Zoekt bovenaan de bon een winkel die geen supermarkt is: een van vroeger, of een bekende naam. */
export function herkenAndere(tekst: string, eerder: BonWinkel[]): BonWinkel | null {
  const kop = ` ${tekst.split('\n').slice(0, 6).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `
  // Heel korte namen staan te vaak toevallig op een bon.
  const past = (naam: string) => {
    const n = naam.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    return n.length >= 4 && kop.includes(` ${n} `)
  }
  const naam = BEKEND.find(past)
  return eerder.find((w) => past(w.naam)) ?? (naam ? andereWinkel(naam) : null)
}

/** Keuze per winkel; zonder keuze tellen supermarkten mee en andere winkels niet. */
export const teltMee = (winkelId: string, keuzes: Record<string, boolean>) => keuzes[winkelId] ?? !isAndere(winkelId)
