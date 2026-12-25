import { rond } from './bedrag.ts'
import { artikelSleutel, maakHerkenner, plat, volleNaam, type Herkenner } from './herken.ts'
import { regelTotaal, type Bon, type BonRegel } from './bonnen.ts'
import { NEDERLANDS, type Maat, type Prijslijst, type Product } from './prijslijst.ts'

export { artikelSleutel } from './herken.ts'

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

/** Wat iemand zelf invulde over artikelen waarvan de bon de inhoud niet zegt, zie inhouden.ts. */
export type Inhouden = Readonly<Record<string, Inhoud | null>>

export interface Optie {
  aanbod: Aanbod
  /**
   * hetzelfde artikel in een andere winkel (soms in een andere verpakking), hetzelfde in je eigen winkel maar meer tegelijk,
   * of een vervanger: een ander merk of type. 'variant': zelfde merk en verpakking, maar één winkel noemt de soort niet
   */
  soort: 'zelfde' | 'verpakking' | 'variant' | 'meer' | 'merk' | 'type'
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
const RE_STUKS = /(?:^|\s)x?(\d+)\s*(?:st\.?|stuks|rollen|tabs|wasbeurten|dosissen|d)(?![a-z])/i

/** Haalt "5x70g", "1,5L" of "12 st." uit een artikelnaam. */
export function leesInhoud(naam: string): Inhoud | null {
  const m = RE_INHOUD.exec(naam)
  if (m) {
    const [factor, maat] = NAAR_BASIS[m[3].toLowerCase()]
    const hoeveel = Number(m[1] ?? 1) * Number(m[2].replace(',', '.')) * factor
    return hoeveel > 0 ? { hoeveel, maat } : null
  }
  return leesStuks(naam)
}

function leesStuks(naam: string): Inhoud | null {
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
  tp: 'tandpasta', deo: 'deodorant', deospray: 'deodorant', koffiepads: 'pads', caps: 'capsules', cups: 'capsules', koffiecapsules: 'capsules', koffiecups: 'capsules',
  sn: 'sneetjes', sneden: 'sneetjes', plakjes: 'sneetjes', mayo: 'mayonaise', chocomelk: 'chocolademelk', frikandel: 'frikandellen', chilli: 'chili', orange: 'sinaasappel', lime: 'limoen',
}
const STOPWOORDEN = new Set(
  'met van de het een en of in voor op per bij aan zonder st stuk stuks pack pak pet blik fles brik doos zak pot sugar the original orig regular taste all one bak pe glas coca'.split(' '),
)

/** "wafeltjes" → "wafel", "rijstwafels" → "rijstwafel" */
function stam(w: string): string {
  if (ZELFDE_WOORD[w]) return stam(ZELFDE_WOORD[w])
  const kort = w.replace(/(?<=.{3})(?:tjes?|jes?)$/, '').replace(/(?<=.{4})(?:en|s)$/, '').replace(/([^aeiou])\1$/, '$1')
  // "reep" en "repen", "vrij" en "vrije" zijn hetzelfde woord
  return (ZELFDE_WOORD[kort] ?? kort).replace(/([aeou])\1/g, '$1').replace(/vrije$/, 'vrij')
}

export function woorden(naam: string): string[] {
  const zonderMaat = plat(naam)
    // "Natuur zonder suikers" is geen suiker.
    .replace(/\bzonder (?:toegevoegde? )?(suiker|alcohol|lactose|gluten)s?\b/g, ' $1vrij ')
    .replace(/\bzonder [a-z]+/g, ' ')
    .replace(/\b0[.,]0\s*%?/g, ' alcoholvrij ')
    .replace(new RegExp(RE_INHOUD, 'gi'), ' ')
    .replace(/&/g, ' ')
  return [
    ...new Set(
      zonderMaat
        .split(/[^a-z.]+|(?<=\.)/)
        .map((w) => {
          const heel = w.replace(/\./g, '')
          if (heel.length < 2 || STOPWOORDEN.has(heel)) return ''
          // "Allesr." is een afkorting: de punt blijft staan, zodat `dekking` dat weet.
          return w.endsWith('.') && heel.length >= 4 && !ZELFDE_WOORD[heel] ? `${heel}.` : stam(heel)
        })
        .filter((w) => w.length > 1),
    ),
  ]
}

/** Een afkorting past waarschijnlijk, maar niet zeker: "mozzar." kan veel zijn. */
const AFKORTING = 0.75
const isAfkorting = (w: string) => w.charCodeAt(w.length - 1) === 46

/**
 * Welk deel van `woord` de andere woorden dekken. "chocoladewafel" is helemaal gedekt door
 * "chocolade" en "wafel"; "wafel" zit helemaal in "rijstwafel".
 */
function dekking(woord: string, andere: string[]): number {
  if (andere.includes(woord)) return 1
  // Dit loopt honderdduizenden keren, vandaar de lus in plaats van `some`.
  const kort = isAfkorting(woord)
  for (const a of andere) {
    if (kort ? a.startsWith(woord.slice(0, -1)) : isAfkorting(a) && woord.startsWith(a.slice(0, -1))) return AFKORTING
  }
  if (kort) return 0
  let letters: boolean[] | null = null
  const dek = (van: number, tot: number) => (letters ??= new Array<boolean>(woord.length).fill(false)).fill(true, van, tot)
  for (const a of andere) {
    if (a.length < 3) continue
    // Achteraan staat wat het is, vooraan maar een kenmerk: paprikachips zijn chips, boterwafels geen boter.
    if (woord.length >= 3 && a.endsWith(woord)) return 1
    if (woord.length >= 4 && a.startsWith(woord)) dek(0, Math.ceil(woord.length / 2))
    if (a.length >= 4 && woord.startsWith(a)) dek(0, a.length)
    if (woord.endsWith(a)) dek(woord.length - a.length, woord.length)
  }
  return letters ? (letters as boolean[]).filter(Boolean).length / woord.length : 0
}

/** Woorden die het product echt anders maken: staan ze maar aan één kant, dan is het geen goede vervanger. */
const SOORTEN = ['suikervrij', 'halfvolle', 'volle', 'mager', 'lactosevrij', 'vegan', 'glutenvrij', 'alcoholvrij', 'proteine'].map(stam)
const GEZOUTEN = stam('gezouten')
const ONGEZOUTEN = stam('ongezouten')
/** Zulke woorden alleen maken twee producten nog niet gelijk: ongezouten boter is geen ongezouten noot. */
const ZEGT_WEINIG = new Set([...SOORTEN, GEZOUTEN, ONGEZOUTEN, 'mini', 'high', 'extra', 'premium', 'verse', 'natuur', 'naturel', 'ultra', 'nutrition', 'classic', 'fijne', 'fijn', 'zeer'].map(stam))

/** Smaken: een vanillewafel is geen chocoladewafel. Staat een smaak maar aan één kant, dan is het een ander product. */
const SMAKEN: [string, RegExp][] = [
  // Hazelnootpasta is altijd met chocolade, ook als dat er niet bij staat.
  ['chocolade', /choc|cacao|hazelnootpasta/], ['vanille', /vanil/], ['aardbei', /aardb|strawberry/], ['bosbes', /bosb|blueberry/], ['framboos', /frambo|fram\.|raspberry/],
  ['banaan', /bana?an/], ['citroen', /citro|lemon/], ['limoen', /limoen|\blime\b/], ['sinaas', /sinaas|orange/], ['appel', /(?<!aard)appel(?!sien)|\bapple/],
  ['kers', /\bkers|cherry/], ['perzik', /perzik|peach/], ['mango', /mango/], ['ananas', /ananas|pineapple/], ['karamel', /[ck]aramel/], ['hazelnoot', /hazeln|noisette/],
  ['kokos', /[ck]o[ck]os|coconut/], ['munt', /\bmunt|\bmint/], ['honing', /honing|honey/], ['kaneel', /kaneel/], ['speculoos', /specul/],
  ['gember', /gember|ginger/], ['paprika', /paprika/], ['knoflook', /knoflook|\blook\b/], ['bosvruchten', /bosvr|rode vr/], ['abrikoos', /abrikoo?s|apricot/], ['passievrucht', /passievr|passion/], ['pistache', /pista/], ['pompelmoes', /pompelmoes|grapefruit/],
]
const smaken = (naam: string) => {
  const n = plat(naam)
  return SMAKEN.filter(([, re]) => re.test(n)).map(([smaak]) => smaak).join()
}
/** Een smaak zegt niet wat het is. Chocolade wel: dat is ook een product. */
const isSmaak = (woord: string) => SMAKEN.some(([smaak, re]) => smaak !== 'chocolade' && re.test(woord))
/** Bij schoonmaak en verzorging is een geur geen reden om iets niet voor te stellen. */
const SMAAKLOOS = new Set<string | null>(['huis', 'lichaam'])

/** Grove indeling, zodat lippenbalsem met colasmaak geen vervanger wordt voor cola. */
const KLASSEN: [string, RegExp][] = [
  ['dier', /dier|hond|kat/],
  ['huis', /huishouden|onderhoud|niet-voeding/],
  ['lichaam', /lichaam|parfum|gezondheid/],
  ['baby', /^baby/],
  ['vers', /groenten.*fruit/],
  ['drank', /drank|dranken|water-frisdrank|koffie-en-thee|wijn/],
]
const klasse = (groep: string) => (groep ? (KLASSEN.find(([, re]) => re.test(plat(groep)))?.[0] ?? 'eten') : null)

/**
 * Afdelingen, om de categorieën van twee winkels te vergelijken: honing (ontbijt) is geen vervanger voor geitenkaas met
 * honing (zuivel). Een categorie kan bij meer dan één afdeling horen.
 */
const AFDELINGEN: [string, RegExp][] = [
  ['zuivel', /zuivel|kaas|eieren/],
  ['bereid', /bereiding|charcuterie|vlees|\bvis\b|beenhouw|maaltijd|salade|vegeta|tapas/],
  ['zoet', /koek|choco|snoep|brood|ontbijt|bakk|dessert/],
  ['droog', /kruiden|conserven|pasta|saus|soep|bakken|noten/],
  ['chips', /chips|noten|borrel/],
  ['diepvries', /diepvries/],
  ['bereid', /diepvries.*(?:pizza|maaltijd|snack)|^diepvries$/],
]
const afdelingen = (groep: string) => AFDELINGEN.filter(([, re]) => re.test(plat(groep))).map(([naam]) => naam)

interface Kandidaat {
  aanbod: Aanbod
  merk: string[]
  woorden: string[]
  groep: string[]
  klasse: string | null
  afdelingen: string[]
  smaken: string
}

/** Zoveel van elke naam moet in de andere terugkomen. */
const MIN_DEEL = 0.55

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
  // Gehakt is geen spinazie met gehakt: van beide namen moet het grootste deel terugkomen.
  return Math.min(a, b) >= MIN_DEEL ? (2 * a * b) / (a + b) : 0
}

/**
 * Bij hetzelfde merk en dezelfde verpakking schrijft elke winkel de naam anders: "Allesreiniger" is ook "Allesr. fête
 * fleurs lentebloem". Dan volstaat het dat alle woorden van de ene naam in de andere staan.
 */
function zitErin(eigen: string[], ander: string[]): boolean {
  if (SOORTEN.some((s) => eigen.includes(s) !== ander.includes(s))) return false
  const alles = (van: string[], naar: string[]) => van.length > 0 && van.every((w) => dekking(w, naar) >= AFKORTING || (w.length >= 4 && naar.some((n) => n.startsWith(w))))
  return alles(eigen, ander) || alles(ander, eigen)
}

/** Hetzelfde product met de prijs per `maat`: wasmiddel telt de ene winkel per liter, de andere per wasbeurt. */
function inMaat(p: Aanbod, maat: Maat): Aanbod {
  if (p.per.maat === maat || p.bonDatum) return p
  const tekst = `${p.naam} ${p.inhoud}`
  const inhoud = maat === 'stuk' ? leesStuks(tekst) : leesInhoud(tekst)
  return inhoud?.maat === maat ? { ...p, per: { prijs: p.prijs / inhoud.hoeveel, maat } } : p
}

/** Drank met en zonder alcohol vervangt elkaar niet. Het percentage staat in de naam: "Limoncello 28%", "Limoncello 0%". */
function verschilInAlcohol(a: string, b: string): boolean {
  const procent = (naam: string) => {
    const m = /(\d+(?:[.,]\d+)?)\s*%/.exec(naam)
    return m ? Number(m[1].replace(',', '.')) : null
  }
  const [x, y] = [procent(a), procent(b)]
  return x !== null && y !== null && x > 0.5 !== y > 0.5
}

/** Alles waarmee we vergelijken, met een index op woorden: duizenden producten één voor één nakijken duurt te lang. */
export interface Catalogus {
  /** per winkel met een prijslijst: welk product er op een bon staat */
  lijsten: Map<string, Herkenner>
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
    // Met Nederlandse prijzen rekenen we nooit als jouw prijs.
    if (!NEDERLANDS.has(keten)) c.lijsten.set(keten, maakHerkenner(producten))
    for (const p of producten) {
      const merk = woorden(p.merk)
      const eigen = woorden(p.naam)
      const zonderMerk = eigen.filter((w) => !merk.includes(w))
      const k: Kandidaat = {
        aanbod: { ...p, keten, bonDatum: null },
        merk,
        // Bij "Coca-Cola" is het merk ook de naam van het product.
        woorden: zegtIets(zonderMerk) ? zonderMerk : zegtIets(eigen) ? eigen : [...new Set([...merk, ...eigen])],
        groep: woorden(p.groep.split('/').join(' ')),
        klasse: klasse(p.groep),
        afdelingen: afdelingen(p.groep),
        smaken: smaken(`${p.merk} ${p.naam}`),
      }
      c.aantal++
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

/** Wat er op een regel van een bon staat: het product uit de prijslijst, of anders de naam zoals gelezen. */
export function herken(regel: BonRegel, keten: string, catalogus: Catalogus): { naam: string; product: Product | null } {
  const product = catalogus.lijsten.get(keten)?.(regel) ?? null
  // Een naam die letterlijk klopt, blijft zoals op de bon.
  const naam = product && artikelSleutel(volleNaam(product)) !== artikelSleutel(regel.naam) ? volleNaam(product) : regel.naam
  return { naam, product }
}

/** Prijs per kg, liter of stuk van een aanbod als je er zoveel van neemt: soms is het goedkoper vanaf een aantal. */
function bijHoeveelheid<T extends Product>(p: T, hoeveel: number): T {
  if (!p.vanaf || (hoeveel * p.per.prijs) / p.prijs < p.vanaf.aantal - 0.05) return p
  return { ...p, prijs: p.vanaf.prijs, per: { ...p.per, prijs: (p.per.prijs * p.vanaf.prijs) / p.prijs } }
}

/** Elk artikel op elke bon, oudste bon eerst, met de prijs van nu als we die kennen. Staat iets twee keer op één bon, dan tellen we het samen. */
function alleAankopen(bonnen: Bon[], catalogus: Catalogus, inhouden: Inhouden): Aankoop[] {
  const uit: Aankoop[] = []
  for (const b of bonnen.toSorted((x, y) => x.datum.localeCompare(y.datum))) {
    const opBon = new Map<string, Aankoop & { betaald: number }>()
    for (const { regel, betaald } of metKorting(b.regels)) {
      if (betaald <= 0 || /^leeggoed/i.test(regel.naam)) continue
      const keten = b.winkel.keten ?? b.winkel.naam
      const { naam, product } = herken(regel, keten, catalogus)
      const sleutel = `${plat(keten)}:${artikelSleutel(naam)}`
      const inhoud: Inhoud =
        regel.eenheid === 'kg'
          ? { hoeveel: 1, maat: 'kg' }
          : product
            ? { hoeveel: product.prijs / product.per.prijs, maat: product.per.maat }
            : (leesInhoud(naam) ?? inhouden[sleutel] ?? { hoeveel: 1, maat: 'verpakking' })
      const vorige = opBon.get(sleutel)
      const samen = vorige?.per.maat === inhoud.maat ? vorige : null
      const hoeveel = regel.aantal * inhoud.hoeveel + (samen?.hoeveel ?? 0)
      const som = betaald + (samen?.betaald ?? 0)
      const per = product && product.per.maat === inhoud.maat ? bijHoeveelheid(product, hoeveel).per : { prijs: som / hoeveel, maat: inhoud.maat }
      opBon.set(sleutel, { sleutel, naam, keten, winkelNaam: b.winkel.naam, datum: b.datum, hoeveel, per, product, betaald: som })
    }
    for (const { betaald: _, ...a } of opBon.values()) uit.push(a)
  }
  return uit
}

/** De laatste keer dat je elk artikel kocht, per keten. */
export const laatsteAankopen = (bonnen: Bon[], catalogus: Catalogus, inhouden: Inhouden = {}): Aankoop[] => [
  ...new Map(alleAankopen(bonnen, catalogus, inhouden).map((a) => [a.sleutel, a])).values(),
]

const DAG = 86_400_000
const dagenVoor = (vandaag: string, dagen: number) => new Date(Date.parse(vandaag) - dagen * DAG).toISOString().slice(0, 10)

/** Over zoveel dagen kijken we hoeveel je per maand koopt. */
const MAAND_VENSTER = 120
const DAGEN_PER_MAAND = 30.4

/** Hoeveel kg, liter of stuks je per maand koopt van elk artikel dat in de laatste maanden op minstens twee dagen op een bon stond. */
export function perMaandGekocht(bonnen: Bon[], catalogus: Catalogus, vandaag: string, inhouden: Inhouden = {}): Map<string, number> {
  const recent = bonnen.filter((b) => b.datum > dagenVoor(vandaag, MAAND_VENSTER) && b.datum <= vandaag)
  const eerste = recent.reduce((d, b) => (b.datum < d ? b.datum : d), vandaag)
  // Met bonnen van één week weten we nog niet hoe een maand eruitziet: dan rekenen we alsof het een hele maand was.
  const maanden = Math.max(DAGEN_PER_MAAND, (Date.parse(vandaag) - Date.parse(eerste)) / DAG + 1) / DAGEN_PER_MAAND
  const groepen = new Map<string, Aankoop[]>()
  for (const a of alleAankopen(recent, catalogus, inhouden)) groepen.set(a.sleutel, [...(groepen.get(a.sleutel) ?? []), a])
  const uit = new Map<string, number>()
  for (const [sleutel, keren] of groepen) {
    const { maat } = keren.at(-1)!.per
    const zelfdeMaat = keren.filter((a) => a.per.maat === maat)
    if (new Set(zelfdeMaat.map((a) => a.datum)).size >= 2) uit.set(sleutel, zelfdeMaat.reduce((s, a) => s + a.hoeveel, 0) / maanden)
  }
  return uit
}

/* ---------- Tips ---------- */

/** Prijzen op oudere bonnen zijn intussen vaak gestegen, dus die stellen we niet meer voor. */
const BON_GELDIG_DAGEN = 60
const DREMPEL = 0.65
/** Zo goed moet de naam passen om van hetzelfde artikel te spreken. */
const DREMPEL_ZELFDE = 0.78
/** De Nederlandse lijst heeft geen categorieën om vergissingen tegen te houden. */
const DREMPEL_HINT = 0.78
/** Huismerken van de winkels waarvan we alleen Nederlandse prijzen hebben. */
const HUISMERKEN = new Set(['AH', 'Jumbo'])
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

/** Zoveel stuks stellen we altijd voor, meer alleen als je er al minstens half zoveel tegelijk koopt. */
const MEER_STUKS = 4

/** Hetzelfde artikel in dezelfde winkel, maar goedkoper per stuk als je er meer tegelijk neemt. */
function meerTegelijk({ product, hoeveel, keten, per }: Aankoop): Optie | null {
  if (!product?.vanaf || per.maat !== product.per.maat) return null
  const { vanaf } = product
  const stuks = (hoeveel * product.per.prijs) / product.prijs
  if (stuks >= vanaf.aantal - 0.05 || vanaf.aantal > Math.max(MEER_STUKS, 2 * stuks) + 0.05) return null
  if (vanaf.prijs >= product.prijs * (1 - MIN_VERSCHIL)) return null
  const aanbod = { ...bijHoeveelheid(product, Infinity), keten, bonDatum: null }
  return { aanbod, soort: 'meer', minder: rond(stuks * (product.prijs - vanaf.prijs)) }
}

/** Hoe we zoeken als de catalogus uit promoties bestaat in plaats van volledige prijslijsten. */
export interface PromoZoeker {
  /** Deze promoties melden we alleen bij het artikel zelf, bv. omdat we de korting niet kennen. */
  enkelZelf: (a: Aanbod) => boolean
}

/**
 * Zoekt hetzelfde artikel goedkoper elders en een goedkopere vervanger in de winkels van `ketens`. `afgewezen` bevat sleutels van `optieSleutel`.
 * Met `promo` telt ook hetzelfde artikel in de winkel waar je het al koopt mee, want daar is het nu in promotie.
 */
export function zoekTips(aankopen: Aankoop[], c: Catalogus, ketens: string[], afgewezen: ReadonlySet<string>, vandaag: string, promo?: PromoZoeker): Tip[] {
  const grens = dagenVoor(vandaag, BON_GELDIG_DAGEN)
  // Winkels zonder prijslijst kennen we alleen van recente eigen bonnen.
  const vanBonnen = (promo ? [] : aankopen)
    .filter((a) => !c.lijsten.has(a.keten) && a.datum >= grens)
    .map((a): Kandidaat => ({
      aanbod: {
        id: `bon:${a.sleutel}`, keten: a.keten, merk: '', naam: a.naam, inhoud: '', groep: '',
        prijs: rond(a.per.prijs * (leesInhoud(a.naam)?.hoeveel ?? 1)), per: a.per, bonDatum: a.datum,
      },
      merk: [], woorden: woorden(a.naam), groep: [], klasse: null, afdelingen: [], smaken: smaken(a.naam),
    }))
  const gewicht = (w: string) => {
    const n = c.opWoord.get(w)?.length ?? 0
    // In een korte lijst promoties zegt een onbekend woord wel iets: dit is waarschijnlijk een ander product.
    return n === 0 && !promo && !kent(w) ? 0 : Math.log(1 + (c.aantal + 1) / (1 + n)) * (ZEGT_WEINIG.has(w) || isSmaak(w) ? 0.3 : 1)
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
    const eigenAfdelingen = eigenKlasse === 'eten' ? afdelingen(aankoop.product!.groep) : []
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
    /** zelfde merk en verpakking, maar één van beide namen zegt niet welke soort het is */
    const variant = new Map<string, Gevonden[]>()
    const ander = new Map<string, Gevonden[]>()
    /** hetzelfde artikel, in promotie in de winkel waar je het koopt */
    const hier: Gevonden[] = []
    for (const van of mogelijk) {
      const zelfdeMerk = merk.length > 0 && van.merk.join() === merk.join()
      const inEigenMaat = zelfdeMerk ? inMaat(van.aanbod, aankoop.per.maat) : van.aanbod
      const a = promo ? inEigenMaat : bijHoeveelheid(inEigenMaat, aankoop.per.maat === inEigenMaat.per.maat ? aankoop.hoeveel : 0)
      const k = a === van.aanbod ? van : { ...van, aanbod: a }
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
      if (promo?.enkelZelf(a)) continue
      if (!ketens.includes(a.keten) || a.per.maat !== aankoop.per.maat || a.per.prijs >= aankoop.per.prijs * (1 - MIN_VERSCHIL)) continue
      if (a.id === aankoop.product?.id || a.id === `bon:${aankoop.sleutel}` || ((a.bonDatum || hint) && a.keten === aankoop.keten)) continue
      if (eigenKlasse && k.klasse && eigenKlasse !== k.klasse) continue
      if (!zelfdeMerk && eigenAfdelingen.length > 0 && k.afdelingen.length > 0 && !eigenAfdelingen.some((x) => k.afdelingen.includes(x))) continue
      if (k.klasse === 'drank' && verschilInAlcohol(aankoop.naam, a.naam)) continue
      if (k.smaken !== eigenSmaken && !SMAAKLOOS.has(k.klasse)) continue
      // Binnen één prijslijst zijn de categorieën goed te vergelijken.
      if (aankoop.product?.groep && a.keten === aankoop.keten && a.groep && a.groep !== aankoop.product.groep) continue
      if (afgewezen.has(optieSleutel(aankoop, a))) continue
      const lijkt = (w: string[], v: string[]) => gelijkenis(w, v, k.groep, gewicht)
      const [zonder, kZonder] = [gezocht, k.woorden].map((lijst) => lijst.filter((w) => !merk.includes(w)))
      const score =
        a.bonDatum && artikelSleutel(a.naam) === zelfdeNaam
          ? 2
          : !zelfdeMerk
            ? lijkt(gezocht, k.woorden)
            : Math.max(lijkt(gezocht, k.woorden), lijkt(zonder, kZonder))
      if (a.per.maat === 'verpakking' && score < 2) continue
      const isZelfde = a.keten !== aankoop.keten && (score === 2 || (zelfdeMerk && score >= DREMPEL_ZELFDE))
      // Een veel grotere verpakking is altijd goedkoper per liter of kilo, dat zegt niets over de winkel.
      if (hint && maatVerschil(a) > Math.LN2) continue
      // Zonder categorieën is een huismerk de enige vervanger die we vertrouwen.
      const isVariant = zelfdeMerk && !isZelfde && a.keten !== aankoop.keten && maatVerschil(a) < 0.05 && zitErin(zonder, kZonder)
      if (hint && !isZelfde && !isVariant && !HUISMERKEN.has(a.merk)) continue
      if (!isZelfde && !isVariant && score < (hint ? DREMPEL_HINT : DREMPEL)) continue
      const vak = isZelfde ? zelfde : isVariant ? variant : ander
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
    for (const [keten, l] of variant) if (!zelfde.has(keten)) elders.push({ ...optie(true, l, goedkoopst), soort: 'variant' })
    const vervangers = [...ander.values()].map((l) => optie(false, l, goedkoopst))
    const isWinst = (o: Optie) => o.minder !== null && o.minder >= 0.05
    const opVoordeel = (a: Optie, b: Optie) => (b.minder ?? 0) - (a.minder ?? 0)

    const meer = promo || !ketens.includes(aankoop.keten) ? null : meerTegelijk(aankoop)
    if (meer && !afgewezen.has(optieSleutel(aankoop, meer.aanbod))) elders.push(meer)
    const opties = elders.filter(isWinst).sort(opVoordeel)
    if (hier.length > 0) opties.unshift({ ...optie(true, hier, goedkoopst), soort: 'zelfde' })
    const vervanger = vervangers.filter(isWinst).sort(opVoordeel)[0]
    if (vervanger) opties.push(vervanger)
    // Een Nederlandse prijs telt alleen als hint: bij een groot verschil, en als we van die winkel niets beters weten.
    const hintVervangers: Optie[] = []
    for (const keten of NEDERLANDS) {
      if (opties.some((o) => o.aanbod.keten === keten)) continue
      const vanKeten = (o: Optie) => o.minder === null && o.aanbod.keten === keten
      const veelLager = (o: Optie, dan: number) => o.aanbod.per.prijs <= dan * HINT_FACTOR
      const hint = elders.find((o) => vanKeten(o) && veelLager(o, aankoop.per.prijs))
      if (hint) opties.push(hint)
      else hintVervangers.push(...vervangers.filter((o) => vanKeten(o) && veelLager(o, Math.min(aankoop.per.prijs, ...opties.filter((x) => x.minder !== null).map((x) => x.aanbod.per.prijs)))))
    }
    // Van de vervangers met een Nederlandse prijs is één genoeg.
    if (hintVervangers.length > 0) opties.push(hintVervangers.sort((a, b) => goedkoopst(a.aanbod, b.aanbod))[0])
    const isVervanger = (o: Optie) => Number(o.soort === 'merk' || o.soort === 'type')
    // Hetzelfde artikel staat altijd bovenaan, ook als het maar een hint is.
    if (opties.length > 0) tips.push({ aankoop, opties: opties.sort((a, b) => isVervanger(a) - isVervanger(b)) })
  }
  return tips.sort((a, b) => voordeel(b) - voordeel(a))
}

/** Het grootste zekere voordeel van een tip. Hints tellen niet mee. */
export const voordeel = (t: Tip) => Math.max(0, ...t.opties.map((o) => o.minder ?? 0))

/** Het voordeel van een tip per maand, voor `hoeveel` per maand. */
export const voordeelPerMaand = (t: Tip, hoeveel: number) => rond((voordeel(t) / t.aankoop.hoeveel) * hoeveel)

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
