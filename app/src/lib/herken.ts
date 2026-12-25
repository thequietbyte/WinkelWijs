// Zoekt welk product uit een prijslijst op een bon staat, ook als de foto niet helemaal juist gelezen is.
import type { BonRegel } from './bonnen'
import type { Product } from './prijslijst'

export const plat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Zelfde artikel op een volgende bon: hoofdletters, leestekens en spaties tellen niet mee. */
export const artikelSleutel = (naam: string) => plat(naam).replace(/[^a-z0-9]/g, '')

export const volleNaam = ({ merk, naam }: Pick<Product, 'merk' | 'naam'>) => (merk ? `${merk} ${naam}` : naam)

/** Zo hard moet een misgelezen naam lijken op die van het product. */
const LIJKT = 0.8
/** Met een artikelnummer erbij volstaat minder: de naam controleert dan alleen of het nummer juist gelezen is. */
const LIJKT_MET_NUMMER = 0.5
/** Is een ander product bijna even goed, dan weten we het niet zeker. */
const VOORSPRONG = 0.04

const paren = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)))
const cijfers = (naam: string) => (plat(naam).match(/\d+/g) ?? []).join(' ')
/** Een "g" achteraan wordt op een foto vaak een 9: "275g" is dan "2759". */
const zelfdeCijfers = (gelezen: string, echt: string) => gelezen === echt || gelezen === `${echt}9`
const dichtbij = (a: number, b: number, marge: number) => Math.abs(a - b) <= b * marge

export type Herkenner = (regel: Pick<BonRegel, 'naam' | 'prijs' | 'nr'>) => Product | null

export function maakHerkenner(producten: Product[]): Herkenner {
  const opNaam = new Map(producten.map((p) => [artikelSleutel(volleNaam(p)), p]))
  let index: { opNummer: Map<string, Product>; grootte: number[]; opPaar: Map<string, number[]> } | null = null
  // Pas nodig als een naam niet letterlijk in de lijst staat.
  const maakIndex = () => {
    const i = { opNummer: new Map(producten.map((p) => [p.id, p])), grootte: [] as number[], opPaar: new Map<string, number[]>() }
    producten.forEach((p, nr) => {
      const eigen = paren(artikelSleutel(volleNaam(p)))
      i.grootte.push(eigen.size)
      for (const paar of eigen) {
        const lijst = i.opPaar.get(paar)
        if (lijst) lijst.push(nr)
        else i.opPaar.set(paar, [nr])
      }
    })
    return i
  }

  const zoek: Herkenner = ({ naam, prijs, nr }) => {
    const { opNummer, grootte, opPaar } = (index ??= maakIndex())
    const eigen = paren(artikelSleutel(naam))
    const opNr = nr ? opNummer.get(nr) : undefined
    if (opNr) {
      const ander = paren(artikelSleutel(volleNaam(opNr)))
      const lijkt = (2 * [...eigen].filter((x) => ander.has(x)).length) / (eigen.size + ander.size)
      if (lijkt >= LIJKT_MET_NUMMER || (lijkt >= 0.3 && dichtbij(prijs, opNr.prijs, 0.1))) return opNr
    }
    // Korte namen ("Melk") lijken te snel op iets anders.
    if (eigen.size < 7) return null
    const gedeeld = new Uint16Array(producten.length)
    for (const paar of eigen) for (const i of opPaar.get(paar) ?? []) gedeeld[i]++
    let beste = -1
    let score = 0
    let tweede = 0
    gedeeld.forEach((n, i) => {
      const s = (2 * n) / (eigen.size + grootte[i])
      if (s > score) {
        tweede = score
        score = s
        beste = i
      } else if (s > tweede) tweede = s
    })
    if (score < LIJKT || score - tweede < VOORSPRONG) return null
    const p = producten[beste]
    // Een andere inhoud is een ander artikel, tenzij de prijs zegt dat we alleen het cijfer fout lazen.
    return zelfdeCijfers(cijfers(naam), cijfers(volleNaam(p))) || dichtbij(prijs, p.prijs, 0.005) ? p : null
  }

  const gevonden = new Map<string, Product | null>()
  return (regel) => {
    const letterlijk = opNaam.get(artikelSleutel(regel.naam))
    if (letterlijk) return letterlijk
    const sleutel = `${regel.nr ?? ''}|${regel.naam}|${regel.prijs}`
    let p = gevonden.get(sleutel)
    if (p === undefined) gevonden.set(sleutel, (p = zoek(regel)))
    return p
  }
}
