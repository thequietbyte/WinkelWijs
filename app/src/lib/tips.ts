import { rond } from './bedrag'
import { regelTotaal, type Bon, type BonRegel } from './bonnen'
import type { Maat, Prijslijst, Product } from './prijslijst'

export interface Inhoud {
  hoeveel: number
  maat: Maat
}

/** Iets wat je elders (of van een ander merk) kan kopen: uit een prijslijst of van een eigen bon. */
export interface Aanbod extends Product {
  keten: string
  /** datum van de bon, of null als de prijs uit een prijslijst komt */
  bonDatum: string | null
}

/** Een artikel dat je koopt, zoals op je laatste bon. */
export interface Aankoop {
  sleutel: string
  naam: string
  keten: string
  winkelNaam: string
  datum: string
  /** aantal kg, liter, stuks of verpakkingen */
  hoeveel: number
  /** de prijs van nu als de winkel een prijslijst heeft, anders wat je betaalde (na korting) */
  per: { prijs: number; maat: Maat }
  /** hetzelfde artikel in de prijslijst van die winkel */
  product: Product | null
}

export interface Optie {
  aanbod: Aanbod
  minder: number
}

export interface Tip {
  aankoop: Aankoop
  /** goedkopere vervangers, per winkel hoogstens één van hetzelfde en één van een ander merk, grootste voordeel eerst */
  opties: Optie[]
}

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
  'met van de het een en of in voor op per bij aan zonder st stuk stuks pack pak pet blik fles brik doos zak pot sugar the original orig regular taste all one bak pe glas coca'.split(' '),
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
    // Achteraan staat wat het is, vooraan maar een kenmerk: paprikachips zijn chips, boterwafels geen boter.
    if (woord.length >= 3 && a.endsWith(woord)) return 1
    if (woord.length >= 4 && a.startsWith(woord)) letters.fill(true, 0, Math.ceil(woord.length / 2))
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

/** Grove indeling, zodat lippenbalsem met colasmaak geen vervanger wordt voor cola. */
const KLASSEN: [string, RegExp][] = [
  ['dier', /dier|hond|kat/],
  ['huis', /huishouden|onderhoud|niet-voeding/],
  ['lichaam', /lichaam|parfum|gezondheid/],
  ['baby', /^baby/],
  ['vers', /groenten.*fruit/],
  ['drank', /drank|dranken|water-frisdrank|wijn/],
]
const klasse = (groep: string) => (groep ? (KLASSEN.find(([, re]) => re.test(plat(groep)))?.[0] ?? 'eten') : null)

interface Kandidaat {
  aanbod: Aanbod
  merk: string[]
  woorden: string[]
  groep: string[]
  klasse: string | null
}

/** 0 tot 1: hoe goed twee artikelnamen op elkaar lijken. Woorden die nergens anders voorkomen tellen niet mee. */
function gelijkenis(eigen: string[], ander: string[], groep: string[], gewicht: (w: string) => number): number {
  if (SOORTEN.some((s) => eigen.includes(s) !== ander.includes(s))) return 0
  if ((eigen.includes(ONGEZOUTEN) && ander.includes(GEZOUTEN)) || (eigen.includes(GEZOUTEN) && ander.includes(ONGEZOUTEN))) return 0
  const deel = (van: string[], naar: string[]) => {
    let som = 0
    let totaal = 0
    for (const w of van) {
      som += dekking(w, naar) * gewicht(w)
      totaal += gewicht(w)
    }
    return totaal > 0 ? som / totaal : 0
  }
  // De categorie helpt ook: een proteïnereep in de groep chocolade past bij "Prot. Chocol. Bar".
  const a = deel(eigen, [...ander, ...groep])
  const b = deel(ander, eigen)
  return a + b > 0 ? (2 * a * b) / (a + b) : 0
}

/** Alles waarmee we vergelijken, met een index op woorden: duizenden producten één voor één nakijken duurt te lang. */
export interface Catalogus {
  lijsten: Map<string, Map<string, Kandidaat>>
  perMerk: Map<string, Kandidaat[]>
  opWoord: Map<string, Kandidaat[]>
  aantal: number
}

export function maakCatalogus(lijsten: Prijslijst[]): Catalogus {
  const c: Catalogus = { lijsten: new Map(), perMerk: new Map(), opWoord: new Map(), aantal: 0 }
  const voegToe = <T,>(m: Map<string, T[]>, k: string, v: T) => {
    const lijst = m.get(k)
    if (lijst) lijst.push(v)
    else m.set(k, [v])
  }
  for (const { keten, producten } of lijsten) {
    const opNaam = new Map<string, Kandidaat>()
    c.lijsten.set(keten, opNaam)
    for (const p of producten) {
      const merk = woorden(p.merk)
      const eigen = woorden(p.naam)
      const zonderMerk = eigen.filter((w) => !merk.includes(w))
      const k: Kandidaat = {
        aanbod: { ...p, keten, bonDatum: null },
        merk,
        // Bij "Coca-Cola" is het merk ook de naam van het product.
        woorden: zegtIets(zonderMerk) ? zonderMerk : [...new Set([...merk, ...eigen])],
        groep: woorden(p.groep.split('/').join(' ')),
        klasse: klasse(p.groep),
      }
      c.aantal++
      opNaam.set(artikelSleutel(`${p.merk}${p.naam}`), k)
      if (p.merk) voegToe(c.perMerk, plat(p.merk), k)
      for (const w of k.woorden) voegToe(c.opWoord, w, k)
    }
  }
  return c
}

const zegtIets = (w: string[]) => w.some((x) => !ZEGT_WEINIG.has(x))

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

/** De laatste keer dat je elk artikel kocht, per keten, met de prijs van nu als we die kennen. */
export function laatsteAankopen(bonnen: Bon[], catalogus: Catalogus): Aankoop[] {
  const laatste = new Map<string, Aankoop>()
  for (const b of bonnen.toSorted((x, y) => x.datum.localeCompare(y.datum))) {
    for (const { regel, betaald } of metKorting(b.regels)) {
      if (betaald <= 0 || /^leeggoed/i.test(regel.naam)) continue
      const keten = b.winkel.keten ?? b.winkel.naam
      const product = catalogus.lijsten.get(keten)?.get(artikelSleutel(regel.naam))?.aanbod ?? null
      const inhoud: Inhoud =
        regel.eenheid === 'kg'
          ? { hoeveel: 1, maat: 'kg' }
          : product
            ? { hoeveel: product.prijs / product.per.prijs, maat: product.per.maat }
            : (leesInhoud(regel.naam) ?? { hoeveel: 1, maat: 'verpakking' })
      const hoeveel = regel.aantal * inhoud.hoeveel
      const per = product && product.per.maat === inhoud.maat ? product.per : { prijs: betaald / hoeveel, maat: inhoud.maat }
      const sleutel = `${plat(keten)}:${artikelSleutel(regel.naam)}`
      laatste.set(sleutel, { sleutel, naam: regel.naam, keten, winkelNaam: b.winkel.naam, datum: b.datum, hoeveel, per, product })
    }
  }
  return [...laatste.values()]
}

/* ---------- Tips ---------- */

/** Prijzen op oudere bonnen zijn intussen vaak gestegen, dus die stellen we niet meer voor. */
const BON_GELDIG_DAGEN = 60
const DREMPEL = 0.5
/** Kleiner verschil is geen tip waard */
const MIN_VERSCHIL = 0.05
/** Bijna even goede vervangers: dan wint de goedkoopste. */
const SPELING = 0.1

/** Waar "Monster" voor staat, weten we van de andere producten van dat merk: energiedrank. */
function soortVanMerk(producten: Kandidaat[], eigen: string[]): string[] {
  const uit = new Set<string>()
  for (const keten of new Set(producten.map((p) => p.aanbod.keten))) {
    const van = producten.filter((p) => p.aanbod.keten === keten)
    if (van.length < 3 && !van.some((p) => p.woorden.some((w) => eigen.includes(w) && !ZEGT_WEINIG.has(w)))) continue
    for (const w of van[0].woorden) if (van.every((p) => p.woorden.includes(w))) uit.add(w)
  }
  return [...uit]
}

/** Zoekt goedkopere vervangers in de winkels van `ketens`. `afgewezen` bevat sleutels van `optieSleutel`. */
export function zoekTips(aankopen: Aankoop[], c: Catalogus, ketens: string[], afgewezen: ReadonlySet<string>, vandaag: string): Tip[] {
  const grens = new Date(Date.parse(vandaag) - BON_GELDIG_DAGEN * 86_400_000).toISOString().slice(0, 10)
  // Winkels zonder prijslijst kennen we alleen van recente eigen bonnen.
  const vanBonnen = aankopen
    .filter((a) => !c.lijsten.has(a.keten) && a.datum >= grens)
    .map((a): Kandidaat => ({
      aanbod: {
        id: `bon:${a.sleutel}`, keten: a.keten, merk: '', naam: a.naam, inhoud: '', groep: '',
        prijs: rond(a.per.prijs * (leesInhoud(a.naam)?.hoeveel ?? 1)), per: a.per, bonDatum: a.datum,
      },
      merk: [], woorden: woorden(a.naam), groep: [], klasse: null,
    }))
  const gewicht = (w: string) => {
    const n = c.opWoord.get(w)?.length ?? 0
    return n === 0 && !kent(w) ? 0 : Math.log(1 + (c.aantal + 1) / (1 + n)) * (ZEGT_WEINIG.has(w) ? 0.3 : 1)
  }
  const alleWoorden = [...c.opWoord.keys()]
  const verwant = new Map<string, string[]>()
  /** Woorden in de catalogus die (een deel van) dit woord bevatten. */
  const verwante = (w: string) => {
    let v = verwant.get(w)
    if (!v) {
      v = alleWoorden.filter((x) => dekking(x, [w]) > 0 || dekking(w, [x]) > 0)
      verwant.set(w, v)
    }
    return v
  }
  const kent = (w: string) => verwante(w).length > 0

  const tips: Tip[] = []
  for (const aankoop of aankopen) {
    const eigen = woorden(aankoop.naam)
    const naam = plat(aankoop.naam)
    const merkNaam = aankoop.product
      ? plat(aankoop.product.merk)
      : ([...c.perMerk.keys()].filter((m) => naam.startsWith(`${m} `) || naam === m).sort((a, b) => b.length - a.length)[0] ?? '')
    const merk = woorden(merkNaam)
    // Van een lang merk ("DUYVIS CRAC-A-NUT") zeggen de latere woorden vaak wat het is.
    const zonderMerk = eigen.filter((w) => w !== merk[0] && (merk.length > 2 || !merk.includes(w)))
    const gezocht = [...new Set([...(zegtIets(zonderMerk) ? zonderMerk : eigen), ...soortVanMerk(c.perMerk.get(merkNaam) ?? [], zonderMerk)])]
    const eigenKlasse = aankoop.product ? klasse(aankoop.product.groep) : null
    const zelfdeNaam = artikelSleutel(aankoop.naam)

    const mogelijk = new Set(vanBonnen)
    for (const w of gezocht) {
      if (ZEGT_WEINIG.has(w)) continue
      for (const v of verwante(w)) for (const k of c.opWoord.get(v) ?? []) mogelijk.add(k)
    }
    const besten = new Map<string, { k: Kandidaat; score: number }[]>()
    for (const k of mogelijk) {
      const a = k.aanbod
      if (!ketens.includes(a.keten) || a.per.maat !== aankoop.per.maat || a.per.prijs >= aankoop.per.prijs * (1 - MIN_VERSCHIL)) continue
      if (a.id === aankoop.product?.id || a.id === `bon:${aankoop.sleutel}` || (a.bonDatum && a.keten === aankoop.keten)) continue
      if (eigenKlasse && k.klasse && eigenKlasse !== k.klasse) continue
      // Binnen één prijslijst zijn de categorieën goed te vergelijken.
      if (aankoop.product?.groep && a.keten === aankoop.keten && a.groep && a.groep !== aankoop.product.groep) continue
      if (afgewezen.has(optieSleutel(aankoop, a))) continue
      const zelfdeMerk = merk.length > 0 && k.merk.join() === merk.join()
      const score = a.bonDatum && artikelSleutel(a.naam) === zelfdeNaam ? 2 : gelijkenis(gezocht, k.woorden, k.groep, gewicht)
      if (a.per.maat === 'verpakking' && score < 2) continue
      if (score < DREMPEL) continue
      const vak = `${a.keten}|${zelfdeMerk}`
      const lijst = besten.get(vak)
      if (lijst) lijst.push({ k, score })
      else besten.set(vak, [{ k, score }])
    }
    const opties = [...besten.values()].map((lijst): Optie => {
      const top = Math.max(...lijst.map((x) => x.score))
      const { aanbod } = lijst.filter((x) => x.score >= top - SPELING).reduce((a, b) => (b.k.aanbod.per.prijs < a.k.aanbod.per.prijs ? b : a)).k
      return { aanbod, minder: rond(aankoop.hoeveel * (aankoop.per.prijs - aanbod.per.prijs)) }
    }).filter((o) => o.minder >= 0.05)
    if (opties.length > 0) tips.push({ aankoop, opties: opties.sort((a, b) => b.minder - a.minder) })
  }
  return tips.sort((a, b) => b.opties[0].minder - a.opties[0].minder)
}

/* ---------- Afgewezen voorstellen ---------- */

export const optieSleutel = (aankoop: Aankoop, aanbod: Aanbod) => `${aankoop.sleutel}>${aanbod.keten}:${aanbod.id}`

const SLEUTEL = 'winkelwijs.afgewezen.v1'

export function laadAfgewezen(opslag: Pick<Storage, 'getItem'> = localStorage): Set<string> {
  try {
    const lijst: unknown = JSON.parse(opslag.getItem(SLEUTEL) ?? '[]')
    return new Set(Array.isArray(lijst) ? (lijst as string[]) : [])
  } catch {
    return new Set()
  }
}

export function bewaarAfgewezen(a: ReadonlySet<string>, opslag: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    opslag.setItem(SLEUTEL, JSON.stringify([...a]))
  } catch {
    // Opslag vol of geblokkeerd: de keuze geldt dan alleen zolang de app open is.
  }
}
