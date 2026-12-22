import { describe, expect, it } from 'vitest'
import { leesGroepen, leesTegels } from './aldi'
import type { Bon, BonRegel } from './bonnen'
import { leesColruyt, nieuwsteBestand } from './colruyt'
import { pakIn, pakUit, type Bestand, type Maat, type Prijslijst, type Product } from './prijslijst'
import { laatsteAankopen, leesInhoud, maakCatalogus, metKorting, optieSleutel, zoekTips, type Tip } from './tips'

const regel = (naam: string, aantal: number, prijs: number, eenheid: BonRegel['eenheid'] = 'stuk'): BonRegel => ({ naam, aantal, prijs, eenheid })
const bon = (keten: string, datum: string, ...regels: BonRegel[]): Bon => ({
  id: keten + datum, winkel: { id: keten, naam: keten, keten, adres: '' }, datum, regels,
})
const product = (merk: string, naam: string, prijs: number, per: number, maat: Maat = 'kg', groep = ''): Product => ({
  id: `${merk} ${naam}`, merk, naam, prijs, inhoud: '', groep, per: { prijs: per, maat },
})
const lijst = (keten: string, ...producten: Product[]): Prijslijst => ({ keten, bijgewerkt: '2026-12-22T00:00:00Z', producten })
const COLRUYT = lijst('Colruyt',
  product('COCA-COLA', 'Zero Sugar 1,5L', 2.23, 1.49, 'l', 'Dranken'),
  product('COCA-COLA', 'Regular Original Taste 1,5L', 2.27, 1.52, 'l', 'Dranken'),
  product('EVERYDAY', 'cola regular 1,5L', 0.56, 0.374, 'l', 'Dranken'),
  product('EVERYDAY', 'cola zero 1,5L', 0.55, 0.364, 'l', 'Dranken'),
  product('MONSTER', 'Zero Sugar Ultra blik 50cl', 1.28, 2.56, 'l', 'Dranken'),
  product('BONI', 'volle melk 1L', 0.99, 0.99, 'l', 'Zuivel'),
  product('BONI', 'boterbonen 1kg', 2.99, 2.99, 'kg', 'Conserven'),
  product('IMPERIAL', 'boter ongezouten 250g', 3.99, 15.96, 'kg', 'Zuivel'),
)
const ALDI = lijst('Aldi',
  product('RIVER', 'Cola', 0.57, 0.38, 'l', 'water-frisdrank/frisdrank'),
  product('COCA-COLA', 'Coca-Cola regular', 8.95, 1.12, 'l', 'water-frisdrank/frisdrank'),
  product('LACURA', 'Shampoo cola', 0.1, 0.1, 'l', 'lichaamsverzorging/haar'),
  product('MILSANI', 'Halfvolle melk', 0.85, 0.85, 'l', 'zuivel/melk'),
  product('MONSTER', 'Energiedrank', 1.75, 3.5, 'l', 'water-frisdrank/energy'),
  product('MONSTER', 'Energiedrank zero sugar ultra', 1.29, 2.58, 'l', 'water-frisdrank/energy'),
  product('MONSTER', 'Energiedrank mango', 1.75, 3.5, 'l', 'water-frisdrank/energy'),
  product('GOLDEN POWER', 'Energiedrank zero', 0.49, 1.96, 'l', 'water-frisdrank/energy'),
)
const VANDAAG = '2026-12-22'
const tipsVoor = (bonnen: Bon[], afgewezen: string[] = [], ketens = ['Colruyt', 'Aldi', 'Delhaize'], lijsten = [COLRUYT, ALDI]) => {
  const c = maakCatalogus(lijsten)
  return zoekTips(laatsteAankopen(bonnen, c), c, ketens, new Set(afgewezen), VANDAAG)
}
const opties = (t: Tip[]) => t.flatMap((x) => x.opties.map((o) => `${o.aanbod.keten}: ${o.aanbod.merk} ${o.aanbod.naam}`.replace('  ', ' ')))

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
  const cola = bon('Colruyt', '2026-09-17', regel('COCA-COLA Regular Original Taste 1,5L', 4, 1.99))

  it('vindt cola van een ander merk, in dezelfde en in een andere winkel', () => {
    const tips = tipsVoor([cola])
    expect(opties(tips)).toEqual(['Colruyt: EVERYDAY cola regular 1,5L', 'Aldi: RIVER Cola', 'Aldi: COCA-COLA Coca-Cola regular'])
  })
  it('rekent met de prijs van nu, niet met die op de oude bon', () => {
    const [{ aankoop, opties: o }] = tipsVoor([cola])
    expect(aankoop.per.prijs).toBe(1.52)
    expect(o[0].minder).toBeCloseTo(4 * (2.27 / 1.52) * (1.52 - 0.374), 1)
  })
  it('weet van andere Monsters dat het energiedrank is', () => {
    expect(opties(tipsVoor([bon('Colruyt', '2026-12-01', regel('MONSTER Zero Sugar Ultra blik 50cl', 12, 1.29))]))).toEqual(['Aldi: GOLDEN POWER Energiedrank zero'])
  })
  it('laat weg wat afgewezen is en stelt dan het volgende voor', () => {
    const [{ aankoop, opties: o }] = tipsVoor([cola])
    expect(opties(tipsVoor([cola], [optieSleutel(aankoop, o[0].aanbod)]))).toEqual(['Aldi: RIVER Cola', 'Aldi: COCA-COLA Coca-Cola regular'])
  })
  it('stelt alleen winkels voor die gekozen zijn', () => {
    expect(opties(tipsVoor([cola], [], ['Colruyt']))).toEqual(['Colruyt: EVERYDAY cola regular 1,5L'])
  })
  it('stelt geen andere melksoort voor, en geen boterbonen voor boter', () => {
    expect(tipsVoor([bon('Colruyt', '2026-12-01', regel('BONI volle melk 1L', 1, 0.99), regel('IMPERIAL boter ongezouten 250g', 1, 3.99))])).toEqual([])
  })
  it('gebruikt recente eigen bonnen van winkels zonder prijslijst', () => {
    const brood = (keten: string, datum: string, prijs: number) => bon(keten, datum, regel('Volkorenbrood', 2, prijs))
    const tips = tipsVoor([brood('Lidl', '2026-12-01', 2.45), brood('Delhaize', '2026-12-05', 1.95)])
    expect(opties(tips)).toEqual(['Delhaize: Volkorenbrood'])
    expect(tips[0].opties[0].minder).toBe(1)
    expect(tipsVoor([brood('Lidl', '2026-12-01', 2.45), brood('Delhaize', '2026-09-05', 1.95)])).toEqual([])
  })
})

describe('prijslijsten', () => {
  it('komen heel terug na inpakken', () => {
    expect(pakUit(JSON.parse(pakIn(ALDI)) as Bestand).producten).toEqual(expect.arrayContaining(ALDI.producten))
  })
  it('leest Colruyt en slaat producten zonder prijs over', () => {
    const basis = { LongName: 'BONI vanille wafel 5x70g', brand: 'BONI', commercialArticleNumber: '37956', topCategoryName: 'Koeken' }
    expect(leesColruyt([
      { ...basis, isPriceAvailable: true, price: { basicPrice: 2.92, measurementUnit: 'K', measurementUnitPrice: 8.35 } },
      { ...basis, isPriceAvailable: false, price: { basicPrice: 0, measurementUnit: '', measurementUnitPrice: 0 } },
    ])).toEqual([{ id: '37956', merk: 'BONI', naam: 'vanille wafel 5x70g', inhoud: '', groep: 'Koeken', prijs: 2.92, per: { prijs: 8.35, maat: 'kg' } }])
  })
  it('kiest het nieuwste bestand', () => {
    expect(nieuwsteBestand('<Key>p/605/2026-12-21-08.json</Key><Key>p/605/2026-12-22-08.json</Key>')).toBe('p/605/2026-12-22-08.json')
  })
})

describe('aldi.be lezen', () => {
  const tegel = (naam: string, prijs: string) =>
    `<div class="product-tile" tabindex="0"><p data-testid="brand-name">MILSANI®</p><h2 class="x" data-testid="product-name">${naam}</h2>` +
    `<span data-testid="tag-current-price-amount">${prijs}</span><span data-testid="tag-sales-unit">6 x 50 cl</span>` +
    `<span data-testid="tag-base-price">per l<!-- --> =<!-- --> <!-- -->1.46</span><a href="https://www.aldi.be/product/melk-1.html">x</a></div>`
  it('leest naam, prijs en prijs per liter', () => {
    expect(leesTegels(tegel('Melk &amp; room', '4.39') + tegel('Zonder prijs', ''), 'zuivel/melk')).toEqual([
      { id: '/product/melk-1.html', naam: 'Melk & room', merk: 'MILSANI', groep: 'zuivel/melk', prijs: 4.39, inhoud: '6 x 50 cl', per: { prijs: 1.46, maat: 'l' } },
    ])
  })
  it('vindt categorieën en slaat herhalingen over', () => {
    const link = (p: string) => `<a href="https://www.aldi.be/producten/${p}.html">x</a>`
    expect(leesGroepen(link('wijn/bubbels') + link('wijn') + link('aldi-merken/milsani') + link('wijn/bubbels'))).toEqual(['wijn/bubbels'])
  })
})
