// Gedeeld door prijzen-ophalen.ts en promos-ophalen.ts.
import { nieuwsteBestand, type ColruytRuw, type LaagRuw } from '../src/lib/colruyt.ts'

export const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function haalMet<T>(url: string, lees: (r: Response) => Promise<T>, geduld = 60_000): Promise<T> {
  for (let poging = 1; ; poging++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'WinkelWijs-prijzen-script/1.0' }, signal: AbortSignal.timeout(geduld) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await lees(r)
    } catch (e) {
      if (poging >= 3) throw new Error(`${url}: ${e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ''}` : e}`)
      await wacht(poging * 10_000)
    }
  }
}

export const haal = (url: string) => haalMet(url, (r) => r.text())
/** Voor grote bestanden, zoals een folder van 50 MB. */
export const haalBestand = (url: string) => haalMet(url, async (r) => new Uint8Array(await r.arrayBuffer()), 180_000)

const BAK = 'https://s3.nasaj.be/colruyt-data'

/** Het laatste openbare dagbestand van github.com/BelgianNoise/colruyt-products-scraper (winkel 605). */
export async function haalColruyt(): Promise<{ datum: string; producten: ColruytRuw[] }> {
  const vanaf = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10)
  const sleutel = nieuwsteBestand(await haal(`${BAK}?list-type=2&prefix=products/605/&start-after=products/605/${vanaf}`))
  if (!sleutel) throw new Error('Geen Colruyt-bestand gevonden in de laatste twee weken')
  console.log(sleutel)
  return {
    datum: /(\d{4}-\d{2}-\d{2})[^/]*$/.exec(sleutel)?.[1] ?? vanaf,
    producten: JSON.parse(await haal(`${BAK}/${sleutel}`)) as ColruytRuw[],
  }
}

/** Hoe laag de prijzen van Colruyt nu zijn, met de grootte van elke korting. Van dezelfde bron als `haalColruyt`. */
export async function haalColruytLaag(): Promise<LaagRuw[]> {
  const { date, data } = JSON.parse(await haal(`${BAK}/prettige-prijzen/605/pp.json`)) as { date: string; data: LaagRuw[] }
  if (!(Date.parse(date) > Date.now() - 4 * 86_400_000)) throw new Error(`Het bestand met kortingen is van ${date}`)
  return data
}
