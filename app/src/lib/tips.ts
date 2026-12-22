import { rond } from './bedrag.ts'
import { regelTotaal, type Bon, type BonRegel } from './bonnen.ts'
import { NEDERLANDS, type Maat, type Prijslijst, type Product } from './prijslijst.ts'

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
  /** hetzelfde artikel in een andere winkel (soms in een andere verpakking), of een vervanger: een ander merk of type */
  soort: 'zelfde' | 'verpakking' | 'merk' | 'type'
  /** null als we het niet zeker weten (Nederlandse prijs) */
  minder: number | null
}

export interface Tip {
  aankoop: Aankoop
  /** eerst hetzelfde artikel in elke andere winkel waar het goedkoper is, dan het voordeligste andere merk of type. Een hint staat achteraan in zijn groep. */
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
  ongez: 'ongezouten', gez: 'gezouten', zout: 'gezouten', gezout: 'gezouten', aardapp: 'aardappel', yog: 'yoghurt', yoghourt: 'yoghurt',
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
    .replace(/\b0[.,]0\s*%?/g, ' alcoholvrij ')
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

/** Smaken: een vanillewafel is geen chocoladewafel. Staat een smaak maar aan één kant, dan is het een ander product. */
const SMAKEN: [string, RegExp][] = [
  // Hazelnootpasta is altijd met chocolade, ook als dat er niet bij staat.
  ['chocolade', /choc|cacao|hazelnootpasta/], ['vanille', /vanil/], ['aardbei', /aardbei|strawberry/], ['framboos', /frambo|fram\.|raspberry/],
  ['banaan', /bana?an/], ['citroen', /citro|lemon/], ['limoen', /limoen|\blime\b/], ['sinaas', /sinaas|orange/], ['appel', /(?<!aard)appel(?!sien)|\bapple/],
  ['kers', /\bkers|cherry/], ['perzik', /perzik|peach/], ['mango', /mango/], ['ananas', /ananas|pineapple/], ['karamel', /[ck]aramel/], ['hazelnoot', /hazeln|noisette/],
  ['kokos', /[ck]o[ck]os|coconut/], ['munt', /\bmunt|\bmint/], ['honing', /honing|honey/], ['kaneel', /kaneel/], ['speculoos', /specul/],
  ['gember', /gember|ginger/], ['paprika', /paprika/], ['knoflook', /knoflook|\blook\b/], ['bosvruchten', /bosvr|rode vr/], ['pompelmoes', /pompelmoes|grapefruit/],
]
const smaken = (naam: string) => {
  const n = plat(naam)
  return SMAKEN.filter(([, re]) => re.test(n)).map(([smaak]) => smaak).join()
}
/** Bij schoonmaak en verzorging is een geur geen reden om iets niet voor te stellen. */
const SMAAKLOOS = new Set<string | null>(['huis', 'lichaam'])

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
  smaken: string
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
    // Met Nederlandse prijzen rekenen we nooit als jouw prijs.
    if (!NEDERLANDS.has(keten)) c.lijsten.set(keten, opNaam)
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
        smaken: smaken(`${p.merk} ${p.naam}`),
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
const DREMPEL = 0.65
/** Zo goed moet de naam passen om van hetzelfde artikel te spreken. */
const DREMPEL_ZELFDE = 0.78
/** De Nederlandse lijst heeft geen categorieën om vergissingen tegen te houden. */
const DREMPEL_HINT = 0.78
/** Belgische en Nederlandse prijzen verschillen in beide richtingen: enkel een veel lagere prijs is een hint waard. */
const HINT_FACTOR = 0.75
/** Kleiner verschil is geen tip waard */
const MIN_VERSCHIL = 0.05
/** Bijna even goede vervangers: dan wint de goedkoopste. */
const SPELING = 0.1

type Gevonden = { k: Kandidaat; score: number }
const isHint = (a: Aanbod) => NEDERLANDS.has(a.keten) && !a.bonDatum

/** Waar "Monster" voor staat, weten we van de andere producten van dat merk: energiedrank. */
function soortVanMerk(producten: Kandidaat[], eigen: string[]): string[] {
  const uit = new Set<string>()
  for (const keten of new Set(producten.map((p) => p.aanbod.keten))) {
    const van = producten.filter((p) => p.aanbod.keten === keten)
    if (van.length < 3 && !van.some((p) => p.woorden.some((w) => eigen.includes(w) && !ZEGT_WEINIG.has(w)))) continue
    for (const w of van[0].woorden) if (!ZEGT_WEINIG.has(w) && van.every((p) => p.woorden.includes(w))) uit.add(w)
  }
  return [...uit]
}

/** Hoe we zoeken als de catalogus uit promoties bestaat in plaats van volledige prijslijsten. */
export interface PromoZoeker {
  /** Van deze promoties kennen we de korting niet: enkel goed om te melden bij het artikel zelf. */
  zonderKorting: (a: Aanbod) => boolean
}

/**
 * Zoekt hetzelfde artikel goedkoper elders en een goedkopere vervanger in de winkels van `ketens`. `afgewezen` bevat sleutels van `optieSleutel`.
 * Met `promo` telt ook hetzelfde artikel in de winkel waar je het al koopt mee, want daar is het nu in promotie.
 */
export function zoekTips(aankopen: Aankoop[], c: Catalogus, ketens: string[], afgewezen: ReadonlySet<string>, vandaag: string, promo?: PromoZoeker): Tip[] {
  const grens = new Date(Date.parse(vandaag) - BON_GELDIG_DAGEN * 86_400_000).toISOString().slice(0, 10)
  // Winkels zonder prijslijst kennen we alleen van recente eigen bonnen.
  const vanBonnen = (promo ? [] : aankopen)
    .filter((a) => !c.lijsten.has(a.keten) && a.datum >= grens)
    .map((a): Kandidaat => ({
      aanbod: {
        id: `bon:${a.sleutel}`, keten: a.keten, merk: '', naam: a.naam, inhoud: '', groep: '',
        prijs: rond(a.per.prijs * (leesInhoud(a.naam)?.hoeveel ?? 1)), per: a.per, bonDatum: a.datum,
      },
      merk: [], woorden: woorden(a.naam), groep: [], klasse: null, smaken: smaken(a.naam),
    }))
  const gewicht = (w: string) => {
    const n = c.opWoord.get(w)?.length ?? 0
    // In een korte lijst promoties zegt een onbekend woord wel iets: dit is waarschijnlijk een ander product.
    return n === 0 && !promo && !kent(w) ? 0 : Math.log(1 + (c.aantal + 1) / (1 + n)) * (ZEGT_WEINIG.has(w) ? 0.3 : 1)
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
    const metSoort = [...new Set([...zonderMerk, ...soortVanMerk(c.perMerk.get(merkNaam) ?? [], zonderMerk)])]
    const gezocht = zegtIets(metSoort) ? metSoort : eigen
    const eigenKlasse = aankoop.product ? klasse(aankoop.product.groep) : null
    const eigenSmaken = smaken(aankoop.naam)
    const zelfdeNaam = artikelSleutel(aankoop.naam)

    const mogelijk = new Set(vanBonnen)
    for (const w of gezocht) {
      if (ZEGT_WEINIG.has(w)) continue
      for (const v of verwante(w)) for (const k of c.opWoord.get(v) ?? []) mogelijk.add(k)
    }
    const eigenMaat = aankoop.product ? aankoop.product.prijs / aankoop.product.per.prijs : (leesInhoud(aankoop.naam)?.hoeveel ?? 1)
    /** Hoe ver de verpakking van die van jou afligt: anderhalve liter vergelijk je liefst met anderhalve liter. */
    const maatVerschil = (a: Aanbod) => Math.abs(Math.log(a.prijs / a.per.prijs / eigenMaat))
    const zelfde = new Map<string, Gevonden[]>()
    const ander = new Map<string, Gevonden[]>()
    /** hetzelfde artikel, in promotie in de winkel waar je het koopt */
    const hier: Gevonden[] = []
    for (const k of mogelijk) {
      const a = k.aanbod
      const hint = isHint(a)
      if (promo && a.keten === aankoop.keten && ketens.includes(a.keten) && !afgewezen.has(optieSleutel(aankoop, a))) {
        const past = aankoop.product
          ? a.id === aankoop.product.id
          : k.smaken === eigenSmaken && (merk.length === 0 || k.merk.length === 0 || k.merk.join() === merk.join()) && gelijkenis(gezocht, k.woorden, k.groep, gewicht) >= DREMPEL_ZELFDE
        if (past) {
          hier.push({ k, score: 1 })
          continue
        }
      }
      if (promo?.zonderKorting(a)) continue
      if (!ketens.includes(a.keten) || a.per.maat !== aankoop.per.maat || a.per.prijs >= aankoop.per.prijs * (1 - MIN_VERSCHIL)) continue
      if (a.id === aankoop.product?.id || a.id === `bon:${aankoop.sleutel}` || ((a.bonDatum || hint) && a.keten === aankoop.keten)) continue
      if (eigenKlasse && k.klasse && eigenKlasse !== k.klasse) continue
      if (k.smaken !== eigenSmaken && !SMAAKLOOS.has(k.klasse)) continue
      // Binnen één prijslijst zijn de categorieën goed te vergelijken.
      if (aankoop.product?.groep && a.keten === aankoop.keten && a.groep && a.groep !== aankoop.product.groep) continue
      if (afgewezen.has(optieSleutel(aankoop, a))) continue
      const zelfdeMerk = merk.length > 0 && k.merk.join() === merk.join()
      const lijkt = (w: string[], v: string[]) => gelijkenis(w, v, k.groep, gewicht)
      const score =
        a.bonDatum && artikelSleutel(a.naam) === zelfdeNaam
          ? 2
          : Math.max(lijkt(gezocht, k.woorden), zelfdeMerk ? lijkt(gezocht.filter((w) => !merk.includes(w)), k.woorden.filter((w) => !merk.includes(w))) : 0)
      if (a.per.maat === 'verpakking' && score < 2) continue
      const isZelfde = a.keten !== aankoop.keten && (score === 2 || (zelfdeMerk && score >= DREMPEL_ZELFDE))
      // Een veel grotere verpakking is altijd goedkoper per liter of kilo, dat zegt niets over de winkel.
      if (hint && maatVerschil(a) > Math.LN2) continue
      // Zonder categorieën is een huismerk de enige vervanger die we vertrouwen.
      if (hint && !isZelfde && a.merk !== 'AH') continue
      if (!isZelfde && score < (hint ? DREMPEL_HINT : DREMPEL)) continue
      const vak = isZelfde ? zelfde : ander
      const lijst = vak.get(a.keten)
      if (lijst) lijst.push({ k, score })
      else vak.set(a.keten, [{ k, score }])
    }
    const optie = (isZelfde: boolean, lijst: Gevonden[], beter: (a: Aanbod, b: Aanbod) => number): Optie => {
      const top = Math.max(...lijst.map((x) => x.score))
      const { aanbod, merk: anderMerk } = lijst.filter((x) => x.score >= top - SPELING).sort((a, b) => beter(a.k.aanbod, b.k.aanbod))[0].k
      const soort = isZelfde ? (maatVerschil(aanbod) > 0.1 ? 'verpakking' : 'zelfde') : anderMerk.join() === merk.join() ? 'type' : 'merk'
      return { aanbod, soort, minder: isHint(aanbod) ? null : rond(aankoop.hoeveel * (aankoop.per.prijs - aanbod.per.prijs)) }
    }
    const goedkoopst = (a: Aanbod, b: Aanbod) => a.per.prijs - b.per.prijs
    const elders = [...zelfde.values()].map((l) => optie(true, l, (a, b) => maatVerschil(a) - maatVerschil(b) || goedkoopst(a, b)))
    const vervangers = [...ander.values()].map((l) => optie(false, l, goedkoopst))
    const isWinst = (o: Optie) => o.minder !== null && o.minder >= 0.05
    const opVoordeel = (a: Optie, b: Optie) => (b.minder ?? 0) - (a.minder ?? 0)

    const opties = elders.filter(isWinst).sort(opVoordeel)
    if (hier.length > 0) opties.unshift({ ...optie(true, hier, goedkoopst), soort: 'zelfde' })
    const vervanger = vervangers.filter(isWinst).sort(opVoordeel)[0]
    if (vervanger) opties.push(vervanger)
    // Een Nederlandse prijs telt alleen als hint: bij een groot verschil, en als we van die winkel niets beters weten.
    for (const keten of NEDERLANDS) {
      if (opties.some((o) => o.aanbod.keten === keten)) continue
      const vanKeten = (o: Optie) => o.minder === null && o.aanbod.keten === keten
      const veelLager = (o: Optie, dan: number) => o.aanbod.per.prijs <= dan * HINT_FACTOR
      const hint =
        elders.find((o) => vanKeten(o) && veelLager(o, aankoop.per.prijs)) ??
        vervangers.find((o) => vanKeten(o) && veelLager(o, Math.min(aankoop.per.prijs, ...opties.map((x) => x.aanbod.per.prijs))))
      if (hint) opties.push(hint)
    }
    const isVervanger = (o: Optie) => Number(o.soort === 'merk' || o.soort === 'type')
    // Hetzelfde artikel staat altijd bovenaan, ook als het maar een hint is.
    if (opties.length > 0) tips.push({ aankoop, opties: opties.sort((a, b) => isVervanger(a) - isVervanger(b)) })
  }
  return tips.sort((a, b) => voordeel(b) - voordeel(a))
}

/** Het grootste zekere voordeel van een tip. Hints tellen niet mee. */
export const voordeel = (t: Tip) => Math.max(0, ...t.opties.map((o) => o.minder ?? 0))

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
