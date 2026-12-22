import type { TekstRegel } from './bonlezer'

async function isPdf(bestand: File): Promise<boolean> {
  // Sommige telefoons geven geen bestandstype mee; elke pdf begint met "%PDF".
  return bestand.type === 'application/pdf' || (await bestand.slice(0, 1024).text()).includes('%PDF-')
}

/** De lezer zelf was niet te laden: geen internet, of de app is intussen vernieuwd. Aan het bestand ligt het niet. */
export class LezerFout extends Error {}
const laadLezer = <T,>(module: Promise<T>) =>
  module.catch((e: unknown) => {
    throw new LezerFout('Lezer niet geladen', { cause: e })
  })

/** Leest een foto of pdf. De grote lezers worden pas geladen als ze nodig zijn. */
export async function leesBestand(bestand: File, opVoortgang: (deel: number) => void): Promise<TekstRegel[]> {
  if (await isPdf(bestand)) {
    const { leesPdf } = await laadLezer(import('./pdf'))
    return leesPdf(bestand, opVoortgang)
  }
  const { leesFoto } = await laadLezer(import('./ocr'))
  return leesFoto(bestand, opVoortgang)
}
