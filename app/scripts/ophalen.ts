// Gedeeld door prijzen-ophalen.ts en promos-ophalen.ts.
import { nieuwsteBestand, type ColruytRuw } from '../src/lib/colruyt.ts'

export const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function haal(url: string): Promise<string> {
  for (let poging = 1; ; poging++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'WinkelWijs-prijzen-script/1.0' }, signal: AbortSignal.timeout(60_000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) {
      if (poging >= 3) throw new Error(`${url}: ${e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ''}` : e}`)
      await wacht(poging * 10_000)
    }
  }
}

/**
 * Het laatste openbare dagbestand van github.com/BelgianNoise/colruyt-products-scraper (winkel 605),
 * of met `voor` (JJJJ-MM-DD) het laatste van voor die dag.
 */
export async function haalColruyt(voor?: string): Promise<{ datum: string; producten: ColruytRuw[] }> {
  const bak = 'https://s3.nasaj.be/colruyt-data'
  const vanaf = new Date((voor ? Date.parse(voor) : Date.now()) - 14 * 86_400_000).toISOString().slice(0, 10)
  const sleutel = nieuwsteBestand(await haal(`${bak}?list-type=2&prefix=products/605/&start-after=products/605/${vanaf}`), voor)
  if (!sleutel) throw new Error(`Geen Colruyt-bestand gevonden in de twee weken voor ${voor ?? 'vandaag'}`)
  console.log(sleutel)
  return {
    datum: /(\d{4}-\d{2}-\d{2})[^/]*$/.exec(sleutel)?.[1] ?? vanaf,
    producten: JSON.parse(await haal(`${bak}/${sleutel}`)) as ColruytRuw[],
  }
}
