import type { TekstRegel } from './bonlezer'

async function isPdf(bestand: File): Promise<boolean> {
  // Sommige telefoons geven geen bestandstype mee; elke pdf begint met "%PDF".
  return bestand.type === 'application/pdf' || (await bestand.slice(0, 1024).text()).includes('%PDF-')
}

/** Leest een foto of pdf. De grote lezers worden pas geladen als ze nodig zijn. */
export async function leesBestand(bestand: File, opVoortgang: (deel: number) => void): Promise<TekstRegel[]> {
  if (await isPdf(bestand)) {
    const { leesPdf } = await import('./pdf')
    return leesPdf(bestand, opVoortgang)
  }
  const { leesFoto } = await import('./ocr')
  return leesFoto(bestand, opVoortgang)
}
