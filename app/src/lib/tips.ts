import type { AldiProduct } from './aldi'
import { rond } from './bedrag'
import { regelTotaal, type Bon, type BonRegel } from './bonnen'

/** 'verpakking': de bon zegt niet hoeveel erin zit, dus alleen te vergelijken met hetzelfde artikel op een andere bon */
export type Maat = 'kg' | 'l' | 'stuk' | 'verpakking'
export interface Inhoud {
  hoeveel: number
  maat: Maat
}

/** Iets wat je elders kan kopen: van een eigen bon of uit het assortiment van Aldi. */
export interface Aanbod {
  id: string
  keten: string
  naam: string
  merk: string
  /** soort product volgens Aldi, leeg bij een eigen bon */
  groep: string
  /** prijs van de verpakking (of per kg bij los gewogen) */
  prijs: number
  inhoud: string
  per: { prijs: number; maat: Maat }
  /** datum van de bon, of null als de prijs van de website komt */
  bonDatum: string | null
}

/** Je laatste aankoop van een artikel. */
export interface Aankoop {
  sleutel: string
  naam: string
  keten: string
  winkelNaam: string
  datum: string
  /** wat je betaalde, korting op dat artikel meegerekend */
  betaald: number
  per: { prijs: number; maat: Maat }
}

export interface Tip {
  aankoop: Aankoop
  aanbod: Aanbod
  minder: number
}

/** Per artikel: welk aanbod is goedgekeurd en wat is afgewezen. */
export type Keuzes = Record<string, { ja?: string; nee: string[] }>

/* ---------- Inhoud ---------- */

const NAAR_BASIS: Record<string, [number, Maat]> = {
  kg: [1, 'kg'], g: [0.001, 'kg'], gr: [0.001, 'kg'],
  l: [1, 'l'], dl: [0.1, 'l'], cl: [0.01, 'l'], ml: [0.001, 'l'],
}
const RE_INHOUD = /(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr?|l|dl|cl|ml)(?![a-z])/i
const RE_STUKS = /(?:^|\s)x?(\d+)\s*(?:st\.?|stuks|rollen|tabs)(?![a-z])/i

/** Haalt "5x70g", "1,5L" of "12 st." uit een artikelnaam. */
export function leesInhoud(naam: string): Inhoud | null {
  const m = RE_INHOUD.exec(naam)
  if (m) {
    const [factor, maat] = NAAR_BASIS[m[3].toLowerCase()]
    const hoeveel = Number(m[1] ?? 1) * Number(m[2].replace(',', '.')) * factor
    return hoeveel > 0 ? { hoeveel, maat } : null
  }
  const stuks = Number(RE_STUKS.exec(naam)?.[1] ?? 0)
  return stuks > 0 ? { hoeveel: stuks, maat: 'stuk' } : null
}

/* ---------- Woorden ---------- */

const ZELFDE_WOORD: Record<string, string> = {
  prot: 'proteine', protein: 'proteine', bar: 'reep', bars: 'reep', repen: 'reep',
  choc: 'chocolade', choco: 'chocolade', chocol: 'chocolade', chocolate: 'chocolade',
  energy: 'energie', drink: 'drank', halfv: 'halfvolle', magere: 'mager', nuts: 'noot',
  wc: 'toilet', eieren: 'ei', vaatwastabs: 'vaatwastabletten', light: 'suikervrij', zero: 'suikervrij',
  ongez: 'ongezouten', gez: 'gezouten', aardapp: 'aardappel', yog: 'yoghurt', yoghourt: 'yoghurt',
}
const STOPWOORDEN = new Set(
  'met van de het een en of in voor op per bij aan zonder st stuk stuks pack pak pet blik fles brik doos zak pot ah boni everyday sugar the original regular all one'.split(' '),
)

const plat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** "wafeltjes" → "wafel", "rijstwafels" → "rijstwafel" */
function stam(w: string): string {
  if (ZELFDE_WOORD[w]) return stam(ZELFDE_WOORD[w])
  const kort = w.replace(/(?<=.{3})(?:tjes?|jes?)$/, '').replace(/(?<=.{4})(?:en|s)$/, '').replace(/([^aeiou])\1$/, '$1')
  // "reep" en "repen", "vrij" en "vrije" zijn hetzelfde woord
  return (ZELFDE_WOORD[kort] ?? kort).replace(/([aeou])\1/g, '$1').replace(/vrije$/, 'vrij')
}

export function woorden(naam: string): string[] {
  const zonderMaat = plat(naam)
    .replace(new RegExp(RE_INHOUD, 'gi'), ' ')
    .replace(/&/g, ' ')
  return [
    ...new Set(
      zonderMaat
        .split(/[^a-z]+/)
        .filter((w) => w.length > 1 && !STOPWOORDEN.has(w))
        .map(stam)
        .filter((w) => w.length > 1),
    ),
  ]
}

/** Zelfde artikel op een volgende bon: hoofdletters, leestekens en spaties tellen niet mee. */
export const artikelSleutel = (naam: string) => plat(naam).replace(/[^a-z0-9]/g, '')

/**
 * Welk deel van `woord` de andere woorden dekken. "chocoladewafel" is helemaal gedekt door
 * "chocolade" en "wafel"; "wafel" zit helemaal in "rijstwafel".
 */
function dekking(woord: string, andere: string[]): number {
  if (andere.includes(woord)) return 1
  const letters = new Array<boolean>(woord.length).fill(false)
  for (const a of andere) {
    if (a.length < 3) continue
    if ((woord.length >= 4 && a.startsWith(woord)) || (woord.length >= 3 && a.endsWith(woord))) return 1
    if (a.length >= 4 && woord.startsWith(a)) letters.fill(true, 0, a.length)
    if (woord.endsWith(a)) letters.fill(true, woord.length - a.length)
  }
  return letters.filter(Boolean).length / woord.length
}

/** Woorden die het product echt anders maken: staan ze maar aan één kant, dan is het geen goede vervanger. */
const SOORTEN = ['suikervrij', 'halfvolle', 'volle', 'mager', 'lactosevrij', 'vegan', 'glutenvrij', 'alcoholvrij'].map(stam)
const GEZOUTEN = stam('gezouten')
const ONGEZOUTEN = stam('ongezouten')
/** Zulke woorden alleen maken twee producten nog niet gelijk: ongezouten boter is geen ongezouten noot. */
const ZEGT_WEINIG = new Set([...SOORTEN, GEZOUTEN, ONGEZOUTEN, 'mini', 'high', 'extra', 'premium', 'verse', 'natuur', 'naturel', 'ultra', 'nutrition', 'classic', 'fijne'].map(stam))

interface Woordenboek {
  gewicht: (w: string) => number
  kent: (w: string) => boolean
}

function maakWoordenboek(namen: string[][]): Woordenboek {
  const telling = new Map<string, number>()
  for (const n of namen) for (const w of n) telling.set(w, (telling.get(w) ?? 0) + 1)
  const alle = [...telling.keys()]
  const bekend = new Map<string, boolean>()
  return {
    gewicht: (w) => Math.log(1 + namen.length / (1 + (telling.get(w) ?? 0))) * (ZEGT_WEINIG.has(w) ? 0.3 : 1),
    kent: (w) => {
      let k = bekend.get(w)
      if (k === undefined) {
        k = telling.has(w) || (w.length >= 4 && alle.some((a) => a.startsWith(w) || a.endsWith(w) || (a.length >= 4 && w.endsWith(a))))
        bekend.set(w, k)
      }
      return k
    },
  }
}

/** 0 tot 1: hoe goed twee artikelnamen op elkaar lijken. Onbekende woorden (meestal merken) tellen niet mee. */
function gelijkenis(eigen: string[], ander: string[], groep: string[], boek: Woordenboek): number {
  if (SOORTEN.some((s) => eigen.includes(s) !== ander.includes(s))) return 0
  if ((eigen.includes(ONGEZOUTEN) && ander.includes(GEZOUTEN)) || (eigen.includes(GEZOUTEN) && ander.includes(ONGEZOUTEN))) return 0
  const deel = (van: string[], naar: string[]) => {
    let som = 0
    let totaal = 0
    for (const w of van) {
      if (!boek.kent(w)) continue
      som += dekking(w, naar) * boek.gewicht(w)
      totaal += boek.gewicht(w)
    }
    return totaal > 0 ? som / totaal : 0
  }
  // Een gedeeld kort woord ("gel", "mix") zegt te weinig.
  if (!eigen.some((w) => !ZEGT_WEINIG.has(w) && w.length >= 3 && dekking(w, ander) > 0 && (w.length >= 4 || boek.gewicht(w) > 5))) return 0
  // De categorie bij Aldi helpt ook: een proteïnereep in de groep chocolade past bij "Prot. Chocol. Bar".
  const a = deel(eigen, [...ander, ...groep])
  const b = deel(ander, eigen)
  return a + b > 0 ? (2 * a * b) / (a + b) : 0
}

/* ---------- Aankopen ---------- */

/** Trekt kortingen af van het artikel waar ze bij horen: op naam, of anders het artikel erboven ("Korting bon"). */
export function metKorting(regels: BonRegel[]): { regel: BonRegel; betaald: number }[] {
  const uit: { regel: BonRegel; betaald: number }[] = []
  for (const r of regels) {
    if (r.prijs > 0) {
      uit.push({ regel: r, betaald: regelTotaal(r) })
      continue
    }
    const w = woorden(r.naam).filter((x) => !/^(?:korting|bonus|bon|reductie|voordeel|promo|actie|xtra)$/.test(x))
    const doel = w.length > 0 ? uit.find((u) => woorden(u.regel.naam).some((x) => w.includes(x))) : uit.at(-1)
    if (doel) doel.betaald = Math.max(0, rond(doel.betaald + regelTotaal(r)))
  }
  return uit
}

function perEenheid(r: BonRegel, betaald: number): { prijs: number; maat: Maat } {
  if (r.eenheid === 'kg') return { prijs: betaald / r.aantal, maat: 'kg' }
  const inhoud = leesInhoud(r.naam) ?? { hoeveel: 1, maat: 'verpakking' as const }
  return { prijs: betaald / r.aantal / inhoud.hoeveel, maat: inhoud.maat }
}

/** De laatste keer dat je elk artikel kocht, per keten. */
export function laatsteAankopen(bonnen: Bon[]): Aankoop[] {
  const laatste = new Map<string, Aankoop>()
  for (const b of bonnen.toSorted((x, y) => x.datum.localeCompare(y.datum))) {
    for (const { regel, betaald } of metKorting(b.regels)) {
      if (betaald <= 0 || /^leeggoed/i.test(regel.naam)) continue
      const keten = b.winkel.keten ?? b.winkel.naam
      const sleutel = `${plat(keten)}:${artikelSleutel(regel.naam)}`
      laatste.set(sleutel, {
        sleutel, naam: regel.naam, keten, winkelNaam: b.winkel.naam, datum: b.datum, betaald, per: perEenheid(regel, betaald),
      })
    }
  }
  return [...laatste.values()]
}

/* ---------- Tips ---------- */

const MATEN: Record<string, Maat> = { kg: 'kg', l: 'l', 'st.': 'stuk', wasbeurt: 'stuk' }

export function aldiAanbod(producten: AldiProduct[]): Aanbod[] {
  return producten.flatMap((p) => {
    const maat = p.perEenheid ? MATEN[p.perEenheid.eenheid] : undefined
    if (!p.perEenheid || !maat) return []
    return { id: p.pad, keten: 'Aldi', naam: p.naam, merk: p.merk, groep: p.groep, prijs: p.prijs, inhoud: p.inhoud, per: { prijs: p.perEenheid.prijs, maat }, bonDatum: null }
  })
}

const bonAanbod = (a: Aankoop): Aanbod => ({
  id: `bon:${a.sleutel}`, keten: a.keten, naam: a.naam, merk: '', groep: '', prijs: rond(a.per.prijs * (leesInhoud(a.naam)?.hoeveel ?? 1)),
  inhoud: '', per: a.per, bonDatum: a.datum,
})

const DREMPEL = 0.5
/** Kleiner verschil is geen tip waard */
const MIN_VERSCHIL = 0.05
const MAX_VOORSTELLEN = 3

export interface Uitkomst {
  /** goedgekeurd, grootste voordeel eerst */
  tips: Tip[]
  /** nog te bevestigen: per artikel het beste voorstel */
  voorstellen: Tip[]
}

export function zoekTips(aankopen: Aankoop[], aldi: Aanbod[], keuzes: Keuzes): Uitkomst {
  const pool = [...aldi, ...aankopen.map(bonAanbod)].map((aanbod) => {
    const merk = woorden(aanbod.merk)
    return { aanbod, merk, groep: woorden(aanbod.groep.split('/').at(-1) ?? ''), woorden: woorden(aanbod.naam), sleutel: artikelSleutel(aanbod.naam) }
  })
  const boek = maakWoordenboek(pool.slice(0, aldi.length).map((p) => p.woorden))
  const uitkomst: Uitkomst = { tips: [], voorstellen: [] }

  for (const aankoop of aankopen) {
    const keuze = keuzes[aankoop.sleutel] ?? { nee: [] }
    if (keuze.nee.length >= MAX_VOORSTELLEN) continue
    const eigen = woorden(aankoop.naam)
    const heeftMerk = (merk: string[]) => merk.length > 0 && merk.every((w) => eigen.includes(w))

    // Een merknaam zegt vaak niet wat iets is ("Monster"). Verkoopt Aldi dat merk ook, dan weten we het van daar.
    const vanMerk = pool.filter((p) => heeftMerk(p.merk))
    const zonderMerk = eigen.filter((w) => !vanMerk.some((p) => p.merk.includes(w)))
    const overlap = (p: (typeof pool)[number]) => p.woorden.filter((w) => zonderMerk.includes(w) && !ZEGT_WEINIG.has(w)).length
    const gedeeld = vanMerk.length > 0 ? vanMerk[0].woorden.filter((w) => vanMerk.every((p) => p.woorden.includes(w))) : []
    const soort = vanMerk.length >= 3 || vanMerk.some((p) => overlap(p) > 0) ? gedeeld : []
    const gezocht = [...new Set([...zonderMerk, ...soort])]

    const kandidaten = pool
      .filter(({ aanbod: a }) => a.keten !== aankoop.keten && a.per.maat === aankoop.per.maat && a.per.prijs < aankoop.per.prijs * (1 - MIN_VERSCHIL) && !keuze.nee.includes(a.id))
      .map((p) => {
        // Alleen tussen bonnen: op de website heten heel verschillende dingen gewoon "Kipfilet".
        const letterlijk = p.aanbod.bonDatum !== null && p.sleutel === artikelSleutel(aankoop.naam)
        const zelfdeMerk = heeftMerk(p.merk)
        const lijkt = (w: string[]) => gelijkenis(w, p.woorden, p.groep, boek)
        const score = letterlijk ? 2 : Math.max(lijkt(gezocht), zelfdeMerk ? lijkt(eigen) : 0)
        return { p, letterlijk, score: score + (zelfdeMerk && score > 0.3 ? 0.25 : 0) }
      })
      .filter((k) => k.score >= DREMPEL)
      .sort((a, b) => b.score - a.score || a.p.aanbod.per.prijs - b.p.aanbod.per.prijs)

    const maakTip = (k: (typeof kandidaten)[number]): Tip => ({
      aankoop, aanbod: k.p.aanbod, minder: rond(aankoop.betaald * (1 - k.p.aanbod.per.prijs / aankoop.per.prijs)),
    })
    if (keuze.ja) {
      const gekozen = pool.find((p) => p.aanbod.id === keuze.ja)
      if (gekozen) {
        // Is het intussen niet meer goedkoper, dan is er ook geen nieuw voorstel nodig.
        const nu = kandidaten.find((k) => k.p === gekozen)
        if (nu) uitkomst.tips.push(maakTip(nu))
        continue
      }
    }
    const beste = kandidaten.at(0)
    if (beste?.letterlijk) uitkomst.tips.push(maakTip(beste))
    else if (beste) uitkomst.voorstellen.push(maakTip(beste))
  }
  const grootsteEerst = (a: Tip, b: Tip) => b.minder - a.minder
  uitkomst.tips.sort(grootsteEerst)
  uitkomst.voorstellen.sort(grootsteEerst)
  return uitkomst
}

/* ---------- Bewaren en ophalen ---------- */

const SLEUTEL = 'winkelwijs.tipkeuzes.v1'

export function laadKeuzes(opslag: Pick<Storage, 'getItem'> = localStorage): Keuzes {
  try {
    return (JSON.parse(opslag.getItem(SLEUTEL) ?? '{}') as Keuzes | null) ?? {}
  } catch {
    return {}
  }
}

export function bewaarKeuzes(k: Keuzes, opslag: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    opslag.setItem(SLEUTEL, JSON.stringify(k))
  } catch {
    // Opslag vol of geblokkeerd: de keuze geldt dan alleen zolang de app open is.
  }
}

export interface AldiPrijzen {
  bijgewerkt: string
  producten: AldiProduct[]
}

export async function haalAldi(signaal?: AbortSignal): Promise<AldiPrijzen> {
  const r = await fetch('/data/aldi.json', { signal: signaal })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as AldiPrijzen
}
