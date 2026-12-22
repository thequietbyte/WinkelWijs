import { describe, expect, it } from 'vitest'
import { bonTotaal } from './bonnen'
import { kiesWinkel, leesDatum, leesKeten, maakRegels, ontleedBon } from './bonlezer'

const nu = new Date(2026, 11, 22)
const lees = (tekst: string) =>
  ontleedBon(tekst.trim().split('\n').map((t) => ({ tekst: t, zekerheid: 95 })), nu)
const kort = (tekst: string) => lees(tekst).regels.map((r) => [r.naam, r.aantal, r.eenheid, r.prijs])

describe('ontleedBon', () => {
  it('leest een eenvoudige bon', () => {
    const bon = lees(`
      ALDI BERINGEN
      Pieter Vanhoudtstraat 84
      Tel 011 12 34 56
      YOGHURT NATUUR 1KG   1,49 A
      BOTER 250G           2,39 A
      SUBTOTAAL            3,88
      TOTAAL EUR           3,88
      BANCONTACT           3,88
      18/12/2026 17:42
    `)
    expect(bon.keten).toBe('Aldi')
    expect(bon.datum).toBe('2026-12-18')
    expect(bon.totaal).toBe(3.88)
    expect(bon.regels.map((r) => [r.naam, r.prijs])).toEqual([
      ['Yoghurt natuur 1kg', 1.49],
      ['Boter 250g', 2.39],
    ])
  })
  it('koppelt een aantal onder of boven het artikel', () => {
    expect(kort(`Tomaten 500 g 3,18 A\n2 x 1,59`)).toEqual([['Tomaten 500 g', 2, 'stuk', 1.59]])
    expect(kort(`2 x 1,59\nTomaten 500 g 3,18 A`)).toEqual([['Tomaten 500 g', 2, 'stuk', 1.59]])
    expect(kort(`Tomaten 500 g\n2 x 1,59 3,18 A`)).toEqual([['Tomaten 500 g', 2, 'stuk', 1.59]])
  })
  it('leest gewicht', () => {
    expect(kort(`BANANEN 2,03 A\n1,200 kg x 1,69 €/kg`)).toEqual([['Bananen', 1.2, 'kg', 1.69]])
    expect(kort(`KIPFILET\n0,845 kg x 11,95 10,10 A`)).toEqual([['Kipfilet', 0.845, 'kg', 11.95]])
  })
  it('leest bonnen met kolommen', () => {
    expect(kort(`COCA-COLA 1,5L  4  2,39  9,56\nKIPFILET 0,845 11,95 10,10\n2 AVOCADO 0,99 1,98`)).toEqual([
      ['Coca-cola 1,5L', 4, 'stuk', 2.39],
      ['Kipfilet', 0.845, 'kg', 11.95],
      ['Avocado', 2, 'stuk', 0.99],
    ])
  })
  it('laat artikelcodes weg en stopt na het totaal', () => {
    expect(kort(`540012345 MELK HALFVOL 1,05\nTE BETALEN 1,05\nBTW 6% 0,06\nIETS ANDERS 9,99`)).toEqual([
      ['Melk halfvol', 1, 'stuk', 1.05],
    ])
  })
  it('leest kortingen, ook als het minteken wegviel', () => {
    expect(kort(`Koffie 8,49\nKorting 1,00-\nTotaal 7,49`)[1]).toEqual(['Korting', 1, 'stuk', -1])
    expect(kort(`Koffie 8,49\nBonus korting 1,00\nTotaal 7,49`)[1]).toEqual(['Bonus korting', 1, 'stuk', -1])
  })
  describe('digitaal kasticket van Colruyt', () => {
    const ticket = (leeggoed: string, betalen: string) => `
      Colruyt Food Retail N.V. Toch ergens een lagere prijs gezien? Bel ons: 02 345 2345.
      Donderdag 17/09/2026 13:23 Tel. winkel : 011 00 00 00 Openingsuren:
      KOOLMIJNLAAN 321 Vr : 08.00 - 21.00
      3580 BERINGEN Za : 08.00 - 20.00
      T Art.Nr Benaming Leeggoed Hoev. Eenhprijs Bedrag
      W INC EUR INC EUR
      A 41517 FRISDRANK Zero blik 50cl 12 1,29 15,48
      A 15414 EVERYDAY rijstwafel volle rijst 100g 2 0,369 0,74
      A 19886 NOTEN paprika 200g 2 1,79 3,58
      Korting bon B1441 25% -0,90
      A 203127 BONI vanille wafel 5x70g 1 2,92 2,92
      Totale korting met Xtra: € 0,90
      FOOD INC TOTAAL GOEDEREN TOT.LEEGGOED TE BETALEN
      € 22,72 € 22,72 € ${leeggoed} € ${betalen}
      268 293 047.00.06 3121 BANCONTACT € ${betalen}
      Totaal betaald € ${betalen}`
    it('leest alle artikelen, de korting, de datum en het totaal', () => {
      const bon = lees(ticket('0,00', '21,82'))
      expect(bon.regels.map((r) => [r.naam, r.aantal, r.prijs])).toEqual([
        ['FRISDRANK Zero blik 50cl', 12, 1.29],
        ['EVERYDAY rijstwafel volle rijst 100g', 2, 0.369],
        ['NOTEN paprika 200g', 2, 1.79],
        ['Korting bon B1441 25%', 1, -0.9],
        ['BONI vanille wafel 5x70g', 1, 2.92],
      ])
      expect([bon.keten, bon.datum, bon.totaal]).toEqual(['Colruyt', '2026-09-17', 21.82])
      expect(bonTotaal(bon)).toBe(21.82)
    })
    it('neemt leeggoed mee', () => {
      const bon = lees(ticket('1,20', '23,02'))
      expect(bon.regels.at(-1)).toMatchObject({ naam: 'Leeggoed', prijs: 1.2 })
      expect(bonTotaal(bon)).toBe(23.02)
    })
  })
  describe('lijst met artikelnummers op een foto', () => {
    const uit = (...rijen: string[]) => lees(['T Art.Nr Benaming Hoev. Eenhprijs Bedrag', ...rijen].join('\n')).regels.map((r) => [r.nr, r.naam, r.aantal, r.prijs, r.twijfel])
    it('bewaart het artikelnummer', () => {
      expect(uit('A 41517 MONSTER blik 50cl 12 1,29 15,48')).toEqual([['41517', 'MONSTER blik 50cl', 12, 1.29, false]])
    })
    it('rekent het aantal uit als dat cijfer wegviel', () => {
      expect(uit('33575 CHIPS Naturel 275g 2,15 2,15', '4 14752 MELK halfvol 1L 0,99 1,98', 'A 1298 KAAS jong 8x35g l 4,78 4,78')).toEqual([
        ['33575', 'CHIPS Naturel 275g', 1, 2.15, false],
        ['14752', 'MELK halfvol 1L', 2, 0.99, false],
        ['1298', 'KAAS jong 8x35g', 1, 4.78, false],
      ])
    })
    it('vraagt na te kijken als de prijs per stuk niet klopt', () => {
      expect(uit('A 45787 WORTELEN tijm 450g 9,99 5,99')).toEqual([['45787', 'WORTELEN tijm 450g', 1, 5.99, true]])
    })
    it('leest door na een naam met "total" of "punten"', () => {
      expect(uit('A 111222 COLGATE TOTAL whitening 75ml 1 4,29 4,29', 'A 5678 BONI asperge punten 190g 1 2,27 2,27', 'A 1234 Melk 1 1,00 1,00')).toHaveLength(3)
    })
  })
  it('ziet "Total" alleen vooraan als totaal', () => {
    expect(lees('COLGATE TOTAL 75ML 3,85\nMELK 1,00\nTOTAL EUR 4,85')).toMatchObject({ totaal: 4.85, regels: [{ prijs: 3.85 }, { prijs: 1 }] })
    expect(lees('MELK 1,00\nTOTAL 1,00').totaal).toBe(1)
  })
  it('duidt slecht leesbare regels aan', () => {
    const { regels } = ontleedBon([{ tekst: 'Speculaas 1,89', zekerheid: 40 }], nu)
    expect(regels[0].twijfel).toBe(true)
  })
  it('geeft een lege bon bij onzin', () => {
    expect(ontleedBon([{ tekst: '~~ |', zekerheid: 5 }], nu)).toEqual({ keten: null, datum: null, regels: [], totaal: null })
  })
})

describe('datum en winkel', () => {
  it('slaat onmogelijke en toekomstige datums over', () => {
    expect(leesDatum('31/02/2026 en 05-12-26', nu)).toBe('2026-12-05')
    expect(leesDatum('24/12/2027', nu)).toBeNull()
  })
  it('leest datums zoals digitale kassabonnen ze schrijven', () => {
    expect(leesDatum('Datum: 2026-12-18 17:42', nu)).toBe('2026-12-18')
    expect(leesDatum('vrijdag 18 december 2026', nu)).toBe('2026-12-18')
    expect(leesDatum('3 mrt. 2026', nu)).toBe('2026-03-03')
    expect(leesDatum('12 stuks 2026', nu)).toBeNull()
  })
  it('herkent de keten alleen als los woord', () => {
    expect(leesKeten('Welkom bij Albert Heijn')).toBe('Albert Heijn')
    expect(leesKeten('Besparen met uw kaart')).toBeNull()
  })
  it('kiest bij twee filialen die van de straat op de bon, anders je eigen winkel', () => {
    const w = (id: string, adres: string) => ({ id, naam: 'Lidl', keten: 'Lidl', adres, lat: 0, lon: 0, plaatsId: 'x' })
    const winkels = [w('1', 'Albert I-laan 27, 3582 Beringen'), w('2', 'Diestersesteenweg 70, 3583 Beringen')]
    expect(kiesWinkel('LIDL\nDiestersesteenweg 70', 'Lidl', winkels, ['1'])?.id).toBe('2')
    expect(kiesWinkel('LIDL', 'Lidl', winkels, ['2'])?.id).toBe('2')
    expect(kiesWinkel('onbekend', null, winkels, ['2', '1'])?.id).toBe('2')
    expect(kiesWinkel('onbekend', null, winkels, [])).toBeUndefined()
  })
})

describe('maakRegels', () => {
  const w = (tekst: string, x0: number, y0: number, zekerheid = 90) => ({ tekst, x0, y0, x1: x0 + 80, y1: y0 + 30, zekerheid })
  it('houdt artikel en prijs samen op een scheve foto', () => {
    // elke rij zakt 24 pixels van links naar rechts; de rijen liggen 45 pixels uit elkaar
    const woorden = [w('2,39', 800, 169), w('Boter', 0, 145), w('250g', 400, 157), w('Melk', 0, 100), w('1L', 400, 112), w('1,05', 800, 124, 40)]
    expect(maakRegels(woorden)).toEqual([
      { tekst: 'Melk 1L 1,05', zekerheid: 40 },
      { tekst: 'Boter 250g 2,39', zekerheid: 90 },
    ])
  })
  it('plakt stukjes van hetzelfde woord weer aan elkaar', () => {
    const woorden = [w('Cho', 0, 100), { ...w('colade', 80, 100), x1: 200 }, w('1,99', 300, 100)]
    expect(maakRegels(woorden)[0].tekst).toBe('Chocolade 1,99')
  })
  it('kan tegen een foto zonder tekst', () => {
    expect(maakRegels([])).toEqual([])
  })
})
