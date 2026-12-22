import { rond } from './bedrag'
import type { BonRegel } from './bonnen'
import { KETENS, type Winkel } from './winkels'

export interface GelezenRegel extends BonRegel {
  /** de foto was hier moeilijk leesbaar */
  twijfel: boolean
}

export interface GelezenBon {
  keten: string | null
  /** JJJJ-MM-DD */
  datum: string | null
  regels: GelezenRegel[]
  /** totaal zoals het op de bon staat */
  totaal: number | null
}

export interface TekstRegel {
  tekst: string
  /** 0-100, zekerheid van de tekstherkenning */
  zekerheid: number
}

/** Een woord met zijn plaats op de foto (in pixels). */
export interface Woord extends TekstRegel {
  x0: number
  y0: number
  x1: number
  y1: number
}

const mediaan = (n: number[]) => n.toSorted((a, b) => a - b)[Math.floor(n.length / 2)] ?? 0

/** Voegt woorden samen met een spatie, behalve als ze tegen elkaar staan (een pdf knipt woorden soms in stukjes). */
function plak(rij: Woord[], hoogte: number): string {
  return rij.reduce((tekst, w, i) => {
    const vorige = rij[i - 1]
    if (!vorige) return w.tekst
    return tekst + (w.x0 - vorige.x1 < hoogte * 0.1 ? '' : ' ') + w.tekst
  }, '')
}

/** Zet losse woorden op een foto of pdf om in rijen tekst, van boven naar onder en van links naar rechts. */
export function maakRegels(woorden: Woord[]): TekstRegel[] {
  const hoogte = mediaan(woorden.map((w) => w.y1 - w.y0))
  const midden = (w: Woord) => (w.y0 + w.y1) / 2
  const rijen: Woord[][] = []
  // Van links naar rechts aanhaken bij het laatste woord van een rij, zodat een wat scheve rij toch één rij blijft.
  for (const w of woorden.toSorted((a, b) => a.x0 - b.x0)) {
    const afstand = (rij: Woord[]) => Math.abs(midden(rij.at(-1)!) - midden(w))
    const rij = rijen.filter((r) => afstand(r) < hoogte * 0.7).toSorted((a, b) => afstand(a) - afstand(b))[0]
    if (rij) rij.push(w)
    else rijen.push([w])
  }
  return rijen
    .toSorted((a, b) => midden(a[0]) - midden(b[0]))
    .map((rij) => ({ tekst: plak(rij, hoogte), zekerheid: Math.min(...rij.map((w) => w.zekerheid)) }))
}

const MIN_ZEKERHEID = 70
const BEDRAG = String.raw`-?\d{1,4}\s?[.,]\s?\d{2}(?!\d)-?`
/** Prijs per stuk of kg: heeft bij Colruyt soms drie decimalen (0,369). */
const EENHEIDSPRIJS = String.raw`-?\d{1,4}\s?[.,]\s?\d{2,3}(?!\d)`
/** Na het bedrag staat vaak nog een munt of een btw-code (A, B, 1, 2...). */
const EINDE = String.raw`\s*(?:€|EUR)?\s*(?:[A-D]|\d)?\s*[*.]?$`
const KEER = String.raw`\s*[xX×*]\s*`

const RE_EIND_BEDRAG = new RegExp(`(?:^|\\s|€)(${BEDRAG})${EINDE}`)
const RE_STUKS = new RegExp(`^(\\d{1,3})${KEER}€?\\s*(${EENHEIDSPRIJS})(?:\\s*€)?(?:\\s*=?\\s*€?\\s*(${BEDRAG}))?${EINDE}`)
const RE_GEWICHT = new RegExp(
  `^(\\d{1,3}\\s?[.,]\\s?\\d{3})\\s*(?:kg)?${KEER}€?\\s*(${EENHEIDSPRIJS})\\s*(?:€|EUR)?\\s*(?:/\\s*kg)?(?:\\s*=?\\s*€?\\s*(${BEDRAG}))?${EINDE}`,
  'i',
)
/** "NAAM 2 1,05 2,10", "NAAM 2 x 1,05 2,10" of "NAAM 0,845 kg 11,95 10,10" */
const RE_KOLOMMEN = new RegExp(
  `^(.*?\\S)\\s+(\\d{1,3}(?:\\s?[.,]\\s?\\d{3})?)\\s*(?:kg|st)?(?:${KEER}|\\s+)€?\\s*(${EENHEIDSPRIJS})\\s+€?\\s*(${BEDRAG})${EINDE}`,
  'i',
)
/** "2 NAAM 1,05 2,10" */
const RE_AANTAL_VOORAAN = new RegExp(`^(\\d{1,3})\\s+(.*?\\S)\\s+€?\\s*(${EENHEIDSPRIJS})\\s+€?\\s*(${BEDRAG})${EINDE}`)

const RE_SUBTOTAAL = /sub\s*-?\s*tota+l/i
/** "Total" telt alleen vooraan: anders is het een naam, zoals "Colgate Total". */
const RE_TOTAAL = /\b(tota{2,}l|te\s+betalen|à\s+payer)\b|^\W*total(?=\s*(?:EUR|€|TTC|général|:|-?\d|$))/i
/** "A 41517 MONSTER Zero": in een lijst met kolommen is dat altijd een artikel. De letter leest een foto soms verkeerd. */
const RE_ARTIKELNR = /^(?:\S\s+)?(\d{4,6})\s+(?=[^\d\s])/
/** Een aantal van 1 leest een foto soms als een letter. */
const RE_EEN = /\s[lI|]\s+(?=\d{1,4}[.,]\d{2,3}\s+\d{1,4}[.,]\d{2}\s*$)/
const RE_TWEE_BEDRAGEN = new RegExp(`\\s${EENHEIDSPRIJS}\\s+${BEDRAG}$`)
const RE_PRIJS_ACHTERAAN = new RegExp(`\\s+(${EENHEIDSPRIJS})$`)
const RE_GEEN_ARTIKEL =
  /\b(bancontact|maestro|visa|mastercard|payconiq|contant|cash|wisselgeld|terug|btw|tva|kassa|ticket|klantenkaart|kaartnr|punten|tel|iban|www|aantal artikelen|afronding|betaald)\b/i
/** Kopregel van de artikellijst; alles daarboven is adres, reclame en openingsuren. */
const RE_LIJSTKOP = /\b(benaming|omschrijving)\b/i
/** "Totale korting: 0,90" herhaalt kortingen die al bij de artikelen staan. */
const RE_SAMENVATTING = /\btotale\b|\d{1,2}[.:]\d{2}\s*-\s*\d{1,2}[.:]\d{2}/i
const RE_KORTING = /korting|reductie|voordeel|bonus|promo/i

function naarGetal(tekst: string): number {
  const min = tekst.startsWith('-') || tekst.endsWith('-')
  const n = Number(tekst.replace(/[\s-]/g, '').replace(',', '.'))
  return min ? -n : n
}

function schoneNaam(ruw: string): string {
  const naam = ruw
    .replace(/^(?:[A-D]\s+)?\d{4,}\s+/, '')
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.)%]+$/gu, '')
    .replace(/\s+/g, ' ')
  if (naam !== naam.toUpperCase()) return naam
  const klein = naam.toLowerCase().replace(/(\d)l\b/g, '$1L')
  return klein.charAt(0).toUpperCase() + klein.slice(1)
}

const isNaam = (tekst: string) => (tekst.match(/\p{L}/gu)?.length ?? 0) >= 2
const klopt = (aantal: number, prijs: number, totaal: number) => Math.abs(aantal * prijs - totaal) < 0.021

const MAANDEN = ['jan', 'feb', 'maa', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

/** Alle datums in de tekst als [jaar, maand, dag]: 18/12/2026, 2026-12-18 en 18 december 2026. */
function* zoekDatums(tekst: string): Generator<[number, number, number]> {
  for (const m of tekst.matchAll(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g)) yield [Number(m[1]), Number(m[2]), Number(m[3])]
  for (const m of tekst.matchAll(/(?<!\d)(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(20\d{2}|\d{2})(?!\d)/g)) {
    yield [Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1])]
  }
  for (const m of tekst.matchAll(/(?<!\d)(\d{1,2})\s+(\p{L}{3,9})\.?\s+(20\d{2})(?!\d)/gu)) {
    const naam = m[2].toLowerCase().replace(/^mrt/, 'maa')
    yield [Number(m[3]), MAANDEN.indexOf(naam.slice(0, 3)) + 1, Number(m[1])]
  }
}

export function leesDatum(tekst: string, nu = new Date()): string | null {
  for (const [jaar, maand, dag] of zoekDatums(tekst)) {
    const d = new Date(jaar, maand - 1, dag, 12)
    const bestaat = d.getMonth() === maand - 1 && d.getDate() === dag
    if (bestaat && jaar >= 2015 && d.getTime() <= nu.getTime() + 86_400_000) {
      return `${jaar}-${String(maand).padStart(2, '0')}-${String(dag).padStart(2, '0')}`
    }
  }
  return null
}

export function leesKeten(tekst: string): string | null {
  const woorden = ` ${tekst.toLowerCase().replace(/[^\p{L}&-]+/gu, ' ')} `
  return KETENS.find((k) => woorden.includes(` ${k.toLowerCase()} `)) ?? null
}

/** "NAAM 2 1,05 2,10", als de som klopt. */
function metKolommen(tekst: string, twijfel: boolean): GelezenRegel | null {
  const m = RE_KOLOMMEN.exec(tekst)
  if (!m || !isNaam(m[1])) return null
  const [aantal, prijs, som] = [m[2], m[3], m[4]].map(naarGetal)
  return klopt(aantal, prijs, som) ? { naam: schoneNaam(m[1]), aantal, eenheid: /[.,]/.test(m[2]) ? 'kg' : 'stuk', prijs, twijfel } : null
}

/**
 * Een artikel uit een lijst met kolommen. Op een foto valt het losse cijfer van het aantal vaak weg:
 * "Melk 1L 0,99 1,98". De prijs per stuk hoort dan niet bij de naam, en het aantal volgt uit de twee bedragen.
 */
function leesKolommen(tekst: string, twijfel: boolean): GelezenRegel | null {
  const volledig = metKolommen(tekst, twijfel)
  if (volledig) return volledig
  const eind = RE_EIND_BEDRAG.exec(tekst)
  if (!eind) return null
  const voor = tekst.slice(0, eind.index)
  const per = RE_PRIJS_ACHTERAAN.exec(voor)
  const naam = per ? voor.slice(0, per.index) : voor
  if (!isNaam(naam)) return null
  const som = naarGetal(eind[1])
  const regel = { naam: schoneNaam(naam), aantal: 1, eenheid: 'stuk' as const, prijs: som, twijfel }
  if (!per || per[1] === eind[1]) return regel
  const prijs = naarGetal(per[1])
  const aantal = Math.round(som / prijs)
  return aantal > 0 && aantal < 100 && klopt(aantal, prijs, som) ? { ...regel, aantal, prijs } : { ...regel, twijfel: true }
}

/** Zoekt artikelen, datum, winkelketen en totaal in de tekst van een kassabon. */
export function ontleedBon(tekstRegels: TekstRegel[], nu = new Date()): GelezenBon {
  const regels: GelezenRegel[] = []
  let totaal: number | null = null
  /** "TE BETALEN" stond er al, het bedrag volgt op de regel eronder */
  let totaalKop: string | null = null
  /** artikelnaam zonder prijs; de prijs staat dan op de volgende regel */
  let losseNaam: { naam: string; twijfel: boolean } | null = null
  /** aantal zonder artikel; hoort bij de volgende regel */
  let losAantal: Pick<BonRegel, 'aantal' | 'eenheid' | 'prijs'> | null = null
  /** onder een kopregel: elk artikel staat dan op één regel, met aantal, prijs per stuk en bedrag */
  let kolommenlijst = false

  for (const { tekst: ruw, zekerheid } of tekstRegels) {
    let tekst = ruw.trim().replace(/\s+/g, ' ')
    const twijfel = zekerheid < MIN_ZEKERHEID
    if (!tekst || RE_SUBTOTAAL.test(tekst)) continue
    if (RE_LIJSTKOP.test(tekst)) {
      regels.length = 0
      losseNaam = losAantal = null
      kolommenlijst = true
      continue
    }
    // Twee bedragen achteraan verraden de kolommen ook als de kopregel onleesbaar was.
    const nr = kolommenlijst || RE_TWEE_BEDRAGEN.test(tekst) ? RE_ARTIKELNR.exec(tekst) : null
    if (nr) {
      tekst = tekst.slice(nr[0].length).replace(RE_EEN, ' 1 ')
      const artikel = leesKolommen(tekst, twijfel)
      if (artikel) {
        regels.push({ ...artikel, nr: nr[1] })
        losseNaam = losAantal = totaalKop = null
        continue
      }
    }
    if (RE_SAMENVATTING.test(tekst)) continue

    const eind = RE_EIND_BEDRAG.exec(tekst)
    if (totaalKop !== null) {
      if (eind && !isNaam(tekst.replace(/EUR/g, ''))) {
        totaal = naarGetal(eind[1])
        const bedragen = tekst.match(new RegExp(BEDRAG, 'g')) ?? []
        if (/leeggoed/i.test(totaalKop) && bedragen.length > 2) voegLeeggoedToe(regels, naarGetal(bedragen.at(-2)!), totaal)
        break
      }
      totaalKop = null
    }
    if (RE_TOTAAL.test(tekst)) {
      if (eind && regels.length > 0) {
        totaal = naarGetal(eind[1])
        break
      }
      if (regels.length > 0) totaalKop = tekst
      continue
    }
    if (RE_GEEN_ARTIKEL.test(tekst)) {
      losseNaam = null
      continue
    }

    const gewicht = RE_GEWICHT.exec(tekst)
    const stuks = gewicht ? null : RE_STUKS.exec(tekst)
    const hoeveel = gewicht ?? stuks
    if (hoeveel) {
      const deel = {
        aantal: naarGetal(hoeveel[1]),
        eenheid: gewicht ? ('kg' as const) : ('stuk' as const),
        prijs: naarGetal(hoeveel[2]),
      }
      const vorige = regels.at(-1)
      if (losseNaam) {
        regels.push({ ...deel, naam: losseNaam.naam, twijfel: twijfel || losseNaam.twijfel })
        losseNaam = null
      } else if (vorige && vorige.aantal === 1 && klopt(deel.aantal, deel.prijs, vorige.prijs)) {
        Object.assign(vorige, deel, { twijfel: twijfel || vorige.twijfel })
      } else {
        losAantal = deel
      }
      continue
    }

    const kolommen = metKolommen(tekst, twijfel)
    if (kolommen) {
      regels.push(kolommen)
      losseNaam = null
      continue
    }
    const vooraan = RE_AANTAL_VOORAAN.exec(tekst)
    if (vooraan && isNaam(vooraan[2])) {
      const [aantal, prijs, som] = [vooraan[1], vooraan[3], vooraan[4]].map(naarGetal)
      if (klopt(aantal, prijs, som)) {
        regels.push({ naam: schoneNaam(vooraan[2]), aantal, eenheid: 'stuk', prijs, twijfel })
        losseNaam = null
        continue
      }
    }

    if (eind) {
      const naam = tekst.slice(0, eind.index)
      const prijs = naarGetal(eind[1])
      if (isNaam(naam)) {
        const past = losAantal && klopt(losAantal.aantal, losAantal.prijs, prijs) ? losAantal : null
        regels.push({ aantal: 1, eenheid: 'stuk', prijs, ...past, naam: schoneNaam(naam), twijfel })
      }
      losAantal = null
      losseNaam = null
    } else {
      losseNaam = isNaam(tekst) ? { naam: schoneNaam(tekst), twijfel } : null
    }
  }

  corrigeerKorting(regels, totaal)
  const alles = tekstRegels.map((r) => r.tekst).join('\n')
  return { keten: leesKeten(alles), datum: leesDatum(alles, nu), regels, totaal }
}

/** Statiegeld staat bij Colruyt apart naast het totaal. Neem het mee als het totaal dan klopt. */
function voegLeeggoedToe(regels: GelezenRegel[], leeggoed: number, totaal: number) {
  const som = regels.reduce((s, r) => s + rond(r.aantal * r.prijs), 0)
  if (leeggoed !== 0 && Math.abs(som + leeggoed - totaal) < 0.005) {
    regels.push({ naam: 'Leeggoed', aantal: 1, eenheid: 'stuk', prijs: leeggoed, twijfel: false })
  }
}

/** Het minteken voor een korting valt op een foto soms weg. Zet het terug als het totaal dan klopt. */
function corrigeerKorting(regels: GelezenRegel[], totaal: number | null) {
  if (totaal === null) return
  const kortingen = regels.filter((r) => r.prijs > 0 && RE_KORTING.test(r.naam))
  const som = regels.reduce((s, r) => s + rond(r.aantal * r.prijs), 0)
  const teVeel = 2 * kortingen.reduce((s, r) => s + rond(r.aantal * r.prijs), 0)
  if (kortingen.length > 0 && Math.abs(som - teVeel - totaal) < 0.005) {
    for (const r of kortingen) r.prijs = -r.prijs
  }
}

/** Kiest de winkel die bij de bon past: zelfde keten, liefst met de straat op de bon, dan een eigen winkel. */
export function kiesWinkel(
  tekst: string,
  keten: string | null,
  winkels: Winkel[],
  eigenIds: string[],
): Winkel | undefined {
  const klein = tekst.toLowerCase()
  const score = (w: Winkel) => {
    const straat = w.adres.split(/\s\d|,/)[0].toLowerCase()
    const eigen = eigenIds.indexOf(w.id)
    return (straat && klein.includes(straat) ? 100 : 0) + (eigen >= 0 ? 50 - Math.min(eigen, 40) : 0)
  }
  const kandidaten = keten ? winkels.filter((w) => w.keten === keten) : []
  const uit = kandidaten.length > 0 ? kandidaten : winkels.filter((w) => eigenIds.includes(w.id))
  return uit.toSorted((a, b) => score(b) - score(a))[0]
}
