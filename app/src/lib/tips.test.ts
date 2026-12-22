import { describe, expect, it } from 'vitest'
import { leesGroepen, leesTegels, type AldiProduct } from './aldi'
import type { Bon, BonRegel } from './bonnen'
import { aldiAanbod, laatsteAankopen, leesInhoud, metKorting, zoekTips, type Keuzes } from './tips'

const regel = (naam: string, aantal: number, prijs: number, eenheid: BonRegel['eenheid'] = 'stuk'): BonRegel => ({ naam, aantal, prijs, eenheid })
const bon = (keten: string, datum: string, ...regels: BonRegel[]): Bon => ({
  id: keten + datum, winkel: { id: keten, naam: keten, keten, adres: '' }, datum, regels,
})
const product = (merk: string, naam: string, prijs: number, per: number, eenheid = 'kg', groep = 'a/b'): AldiProduct => ({
  pad: `/product/${merk}-${naam}`, merk, naam, prijs, inhoud: '', groep, perEenheid: { prijs: per, eenheid },
})
const ASSORTIMENT = [
  product('MILSANI', 'Halfvolle melk', 0.95, 0.95, 'l'),
  product('MILSANI', 'Volle melk', 0.89, 0.89, 'l'),
  product('MONSTER', 'Energiedrank', 1.75, 3.5, 'l'),
  product('MONSTER', 'Energiedrank zero sugar ultra', 1.29, 2.58, 'l'),
  product('MONSTER', 'Energiedrank mango', 1.75, 3.5, 'l'),
  product('GOLDEN POWER', 'Energiedrank zero', 0.49, 1.96, 'l'),
  product('CHOCOMEL', 'Chocolademelk', 1.29, 1.29, 'l'),
  product('ALDI SPORTS', 'Proteïnerepen, 7 st.', 5.99, 19.02, 'kg', 'snoep/chocolade'),
  product('OLÉ', 'Chocoladewafeltje, 10 st.', 3.99, 12.09),
  product('JOY NUTS', 'Borrelnoten', 1.25, 5),
  product('DUYVIS', 'Crac-A-Nut', 2.83, 7.08),
  product('', 'Appels', 1.99, 1.99),
]
const tipsVoor = (bonnen: Bon[], keuzes: Keuzes = {}) => zoekTips(laatsteAankopen(bonnen), aldiAanbod(ASSORTIMENT), keuzes)
const namen = (t: { aankoop: { naam: string }; aanbod: { naam: string } }[]) => t.map((x) => [x.aankoop.naam, x.aanbod.naam])

describe('leesInhoud', () => {
  it.each([
    ['BONI vanille wafel 5x70g', 0.35, 'kg'],
    ['Cola 1,5L', 1.5, 'l'],
    ['MONSTER blik 50cl', 0.5, 'l'],
    ['Eieren 12 st.', 12, 'stuk'],
  ])('%s', (naam, hoeveel, maat) => {
    const i = leesInhoud(naam)
    expect(i?.hoeveel).toBeCloseTo(hoeveel)
    expect(i?.maat).toBe(maat)
  })
  it('geeft null zonder inhoud', () => expect(leesInhoud('Volkorenbrood')).toBeNull())
})

describe('kortingen', () => {
  it('trekt een korting zonder naam af van het artikel erboven', () => {
    const r = metKorting([regel('DUYVIS noten 200g', 2, 1.79), regel('Korting bon B1441 25%', 1, -0.9), regel('Melk', 1, 1)])
    expect(r.map((x) => x.betaald)).toEqual([2.68, 1])
  })
  it('zoekt het artikel op naam', () => {
    const r = metKorting([regel('Philadelphia', 1, 3.99), regel('Koffie', 1, 8.49), regel('Bonus philadelphia', 1, -1)])
    expect(r.map((x) => x.betaald)).toEqual([2.99, 8.49])
  })
})

describe('zoekTips', () => {
  const colruyt = bon('Colruyt', '2026-09-17',
    regel('MONSTER Zero Sugar Ultra blik 50cl', 12, 1.29),
    regel('CHOCOMEL chocolademelk PET 30cl', 2, 1.29),
    regel('DUYVIS CRAC-A-NUT paprika 200g', 2, 1.79),
    regel('Korting bon B1441 25%', 1, -0.9),
    regel('CRUMBEL mini wafel chocolade 250g', 1, 3.73),
    regel('ISOSTAR High Prot. Chocol.Crispy Bar 55g', 3, 2.73),
    regel('BONI volle melk 1L', 1, 0.89),
  )

  it('stelt goedkopere vervangers voor, grootste voordeel eerst', () => {
    const { tips, voorstellen } = tipsVoor([colruyt])
    expect(tips).toEqual([])
    expect(namen(voorstellen)).toEqual([
      ['ISOSTAR High Prot. Chocol.Crispy Bar 55g', 'Proteïnerepen, 7 st.'],
      ['MONSTER Zero Sugar Ultra blik 50cl', 'Energiedrank zero'],
      ['CHOCOMEL chocolademelk PET 30cl', 'Chocolademelk'],
      ['CRUMBEL mini wafel chocolade 250g', 'Chocoladewafeltje, 10 st.'],
    ])
    expect(voorstellen[1].minder).toBe(3.72)
  })

  it('onthoudt een goedgekeurde en een afgewezen vervanger', () => {
    const [isostar, monster] = tipsVoor([colruyt]).voorstellen
    const { tips, voorstellen } = tipsVoor([colruyt], {
      [isostar.aankoop.sleutel]: { ja: isostar.aanbod.id, nee: [] },
      [monster.aankoop.sleutel]: { nee: [monster.aanbod.id] },
    })
    expect(namen(tips)).toEqual([['ISOSTAR High Prot. Chocol.Crispy Bar 55g', 'Proteïnerepen, 7 st.']])
    expect(namen(voorstellen).some(([a]) => a.startsWith('MONSTER'))).toBe(false)
  })

  it('vergelijkt hetzelfde artikel tussen eigen bonnen zonder te vragen', () => {
    const { tips } = tipsVoor([bon('Colruyt', '2026-12-01', regel('Volkorenbrood', 2, 2.45)), bon('Delhaize', '2026-12-05', regel('VOLKORENBROOD', 1, 1.95))])
    expect(namen(tips)).toEqual([['Volkorenbrood', 'VOLKORENBROOD']])
    expect(tips[0].minder).toBe(1)
  })

  it('stelt geen andere melksoort voor en niets zonder gekende inhoud', () => {
    const { tips, voorstellen } = tipsVoor([bon('Colruyt', '2026-12-01', regel('BONI volle melk 1L', 1, 0.9), regel('Appels', 1, 5))])
    expect([...tips, ...voorstellen]).toEqual([])
  })

  it('kijkt naar de laatste aankoop', () => {
    const duur = bon('Colruyt', '2026-11-01', regel('BONI halfvolle melk 1L', 6, 1.25))
    const nu = bon('Colruyt', '2026-12-01', regel('BONI halfvolle melk 1L', 6, 0.9))
    expect(tipsVoor([duur]).voorstellen).toHaveLength(1)
    expect(tipsVoor([nu, duur]).voorstellen).toHaveLength(0)
  })
})

describe('aldi.be lezen', () => {
  const tegel = (naam: string, prijs: string) =>
    `<div class="product-tile" tabindex="0"><p data-testid="brand-name">MILSANI®</p><h2 class="x" data-testid="product-name">${naam}</h2>` +
    `<span data-testid="tag-current-price-amount">${prijs}</span><span data-testid="tag-sales-unit">6 x 50 cl</span>` +
    `<span data-testid="tag-base-price">per l<!-- --> =<!-- --> <!-- -->1.46</span><a href="https://www.aldi.be/product/melk-1.html">x</a></div>`
  it('leest naam, prijs en prijs per liter', () => {
    expect(leesTegels(tegel('Melk &amp; room', '4.39') + tegel('Zonder prijs', ''), 'zuivel/melk')).toEqual([
      { pad: '/product/melk-1.html', naam: 'Melk & room', merk: 'MILSANI', groep: 'zuivel/melk', prijs: 4.39, inhoud: '6 x 50 cl', perEenheid: { prijs: 1.46, eenheid: 'l' } },
    ])
  })
  it('vindt categorieën en slaat herhalingen over', () => {
    const link = (p: string) => `<a href="https://www.aldi.be/producten/${p}.html">x</a>`
    expect(leesGroepen(link('wijn/bubbels') + link('wijn') + link('aldi-merken/milsani') + link('wijn/bubbels'))).toEqual(['wijn/bubbels'])
  })
})
