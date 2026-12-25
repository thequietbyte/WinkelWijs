// Promoties van winkels: scripts/promos-ophalen.ts verzamelt ze elke dag, het scherm Promo's en de melding op de telefoon gebruiken ze.

import type { Bon } from './bonnen.ts'
import type { Prijslijst, Product } from './prijslijst.ts'
import { artikelSleutel, herken, laatsteAankopen, maakCatalogus, metKorting, optieSleutel, zoekTips, type Aankoop, type Catalogus, type Inhouden, type Optie } from './tips.ts'

export interface Promo extends Omit<Product, 'per'> {
  keten: string
  /** null als de winkel geen prijs per kg, liter of stuk vermeldt */
  per: Product['per'] | null
  /** prijs zonder promotie, null als we die niet kennen */
  van: number | null
  /** bv. "-20%" of "1 + 1 gratis"; leeg als we de korting niet kennen */
  label: string
  /** JJJJ-MM-DD */
  begin: string | null
  einde: string | null
  /** vanaf zoveel stuks geldt `prijs`; weg als dat al vanaf één stuk is of we het niet weten */
  aantal?: number
  /** gemiddelde prijs van de laatste 30 dagen, als de prijs daar nu duidelijk onder zit */
  gemiddeld?: number
  /** klantenapp die je nodig hebt om de korting te krijgen */
  app?: string
}

/** Zoals bewaard in public/data/promos.json. */
export interface PromoBestand {
  winkels: Record<string, { bijgewerkt: string; promos: Promo[]; /** de folders waar ze uit komen */ bron?: string }>
}

/** Winkels waarvan we de promoties kunnen lezen. */
export const MET_PROMOS = ['Aldi', 'Colruyt', 'Jumbo', 'Lidl']

/** Label van een artikel dat veel minder kost dan zijn gemiddelde, zonder dat we een korting kennen. */
export const EXTRA_LAAG = 'extra laag geprijsd'

/** Deze winkels laten hun promoties niet of maar voor een deel lezen. We verwijzen naar hun eigen pagina. */
export const PROMO_PAGINA: Record<string, string> = {
  'Albert Heijn': 'https://www.ah.be/bonus',
  Carrefour: 'https://www.carrefour.be/nl/al-onze-promoties',
  Delhaize: 'https://folder-nl.delhaize.be/',
  Jumbo: 'https://www.jumbo.com/nl-be/aanbiedingen',
  Okay: 'https://www.okay.be/nl',
  Spar: 'https://www.mijnspar.be/promoties/folders',
}

/** Leesbare korting, of '' als niet zeker is dat je minder betaalt ("OP=OP" en "XXL" zijn geen korting). */
export function kortingLabel(tekst: string, prijs: number, van: number | null): string {
  const kort = tekst
    .replace(/^ACTIE\s*/i, '')
    .replace(/[–−]/g, '-')
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\b(\d)de\b/i, '$1e')
    .trim()
    .toLowerCase()
  if (/gratis|\d\s*%/.test(kort)) return kort
  if (van === null || van <= prijs) return ''
  return /^\d+ voor$/.test(kort) ? kort : `-${Math.floor((1 - prijs / van) * 100 + 1e-6)}%`
}

export const promoSleutel = (p: Pick<Promo, 'keten' | 'id' | 'label' | 'begin'>) => `${p.keten}:${p.id}:${p.label}:${p.begin ?? ''}`

/** Zonder einddatum vertrouwen we een promotie nog enkele dagen na de laatste keer dat ze op de site stond. */
const ZONDER_EINDE_DAGEN = 3

export function geldigePromos(bestand: PromoBestand, vandaag: string): Promo[] {
  const grens = new Date(Date.parse(vandaag) - ZONDER_EINDE_DAGEN * 86_400_000).toISOString().slice(0, 10)
  return Object.values(bestand.winkels).flatMap(({ bijgewerkt, promos }) =>
    promos.filter((p) => (p.einde ? p.einde >= vandaag : bijgewerkt.slice(0, 10) >= grens)),
  )
}

/* ---------- Wat je vaak koopt ---------- */

/** Een promotie vanaf meer stuks tonen we enkel bij het artikel zelf: voor iets anders is dat geen goede ruil. */
const MAX_AANTAL = 4

/** Op zoveel verschillende bonnen moet een artikel staan om het vaak te noemen. */
export const VAAK = 2

export function vaakGekocht(bonnen: Bon[], catalogus: Catalogus, inhouden: Inhouden = {}): Aankoop[] {
  const keren = new Map<string, number>()
  for (const b of bonnen) {
    for (const naam of new Set(metKorting(b.regels).map((r) => artikelSleutel(herken(r.regel, b.winkel.keten ?? b.winkel.naam, catalogus).naam)))) keren.set(naam, (keren.get(naam) ?? 0) + 1)
  }
  return laatsteAankopen(bonnen, catalogus, inhouden).filter((a) => (keren.get(artikelSleutel(a.naam)) ?? 0) >= VAAK)
}

/* ---------- Promoties bij wat je koopt ---------- */

export interface PromoTip {
  aankoop: Aankoop
  promos: { promo: Promo; soort: Exclude<Optie['soort'], 'meer'> }[]
}

/**
 * Promoties op artikelen die je vaak koopt, in de winkels van `ketens`. In een andere winkel of van een ander merk
 * tonen we ze alleen als je dan echt minder betaalt dan nu.
 */
export function zoekPromos(vaak: Aankoop[], promos: Promo[], ketens: string[], afgewezen: ReadonlySet<string>, vandaag: string): PromoTip[] {
  const perKeten = new Map<string, Prijslijst>()
  const opSleutel = new Map<string, Promo>()
  for (const p of promos) {
    if (!ketens.includes(p.keten) || opSleutel.has(`${p.keten}:${p.id}`)) continue
    opSleutel.set(`${p.keten}:${p.id}`, p)
    let lijst = perKeten.get(p.keten)
    if (!lijst) perKeten.set(p.keten, (lijst = { keten: p.keten, bijgewerkt: '', producten: [] }))
    lijst.producten.push({ ...p, per: p.per ?? { prijs: p.prijs, maat: 'verpakking' } })
  }
  const promoVan = (a: { keten: string; id: string }) => opSleutel.get(`${a.keten}:${a.id}`)
  const tips = zoekTips(vaak, maakCatalogus([...perKeten.values()]), ketens, afgewezen, vandaag, { enkelZelf: (a) => !promoVan(a)?.label || (promoVan(a)?.aantal ?? 1) > MAX_AANTAL })
  const begint = (t: PromoTip) => t.promos.map((x) => x.promo.begin ?? '').sort()[0]
  const isZelfde = (t: PromoTip) => Number(t.promos.some((x) => x.soort === 'zelfde' || x.soort === 'verpakking'))
  return tips
    .map(({ aankoop, opties }) => ({
      aankoop,
      promos: opties.flatMap(({ aanbod, soort }) => {
        const promo = promoVan(aanbod)
        return promo && soort !== 'meer' ? [{ promo, soort }] : []
      }),
    }))
    .sort((a, b) => Number(begint(a) > vandaag) - Number(begint(b) > vandaag) || isZelfde(b) - isZelfde(a))
}

export const promoAfwijzen = (aankoop: Aankoop, p: Promo) => optieSleutel(aankoop, { ...p, per: { prijs: 0, maat: 'verpakking' }, bonDatum: null })
