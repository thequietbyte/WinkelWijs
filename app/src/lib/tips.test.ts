import { describe, expect, it } from 'vitest'
import { leesGroepen, leesTegels } from './aldi'
import type { Bon, BonRegel } from './bonnen'
import { leesCheckjebon } from './checkjebon'
import { leesColruyt, nieuwsteBestand } from './colruyt'
import { pakIn, pakUit, type Bestand, type Maat, type Prijslijst, type Product } from './prijslijst'
import { laatsteAankopen, leesInhoud, maakCatalogus, metKorting, optieSleutel, perMaandGekocht, voordeel, voordeelPerMaand, zoekTips, type Tip } from './tips'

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

  it('zet dezelfde cola in een andere winkel eerst, dan één ander merk', () => {
    const tips = tipsVoor([cola])
    expect(opties(tips)).toEqual(['Aldi: COCA-COLA Coca-Cola regular', 'Colruyt: EVERYDAY cola regular 1,5L'])
    expect(tips[0].opties.map((o) => o.soort)).toEqual(['verpakking', 'merk'])
  })
  it('rekent met de prijs van nu, niet met die op de oude bon', () => {
    const [{ aankoop, opties: o }] = tipsVoor([cola])
    expect(aankoop.per.prijs).toBe(1.52)
    expect(o[1].minder).toBeCloseTo(4 * (2.27 / 1.52) * (1.52 - 0.374), 1)
  })
  it('weet van andere Monsters dat het energiedrank is', () => {
    expect(opties(tipsVoor([bon('Colruyt', '2026-12-01', regel('MONSTER Zero Sugar Ultra blik 50cl', 12, 1.29))]))).toEqual(['Aldi: GOLDEN POWER Energiedrank zero'])
  })
  it('laat weg wat afgewezen is en stelt dan het volgende voor', () => {
    const [{ aankoop, opties: o }] = tipsVoor([cola])
    expect(opties(tipsVoor([cola], [optieSleutel(aankoop, o[1].aanbod)]))).toEqual(['Aldi: COCA-COLA Coca-Cola regular', 'Aldi: RIVER Cola'])
  })
  it('stelt alleen winkels voor die gekozen zijn', () => {
    expect(opties(tipsVoor([cola], [], ['Colruyt']))).toEqual(['Colruyt: EVERYDAY cola regular 1,5L'])
  })
  it('stelt geen andere melksoort voor, en geen boterbonen voor boter', () => {
    expect(tipsVoor([bon('Colruyt', '2026-12-01', regel('BONI volle melk 1L', 1, 0.99), regel('IMPERIAL boter ongezouten 250g', 1, 3.99))])).toEqual([])
  })
  it('ziet een andere smaak niet als vervanger', () => {
    const wafels = lijst('Colruyt',
      product('BONI', 'vanille wafel 5x70g', 2.92, 8.35, 'kg', 'Koeken'),
      product('BONI', 'vanille choco wafel 450g', 1.78, 3.96, 'kg', 'Koeken'),
      product('EVERYDAY', 'wafels 700g', 1.4, 2, 'kg', 'Koeken'),
      product('EVERYDAY', 'vanillewafels 700g', 3.5, 5, 'kg', 'Koeken'))
    expect(opties(tipsVoor([bon('Colruyt', '2026-12-01', regel('BONI vanille wafel 5x70g', 1, 2.92))], [], ['Colruyt'], [wafels]))).toEqual(['Colruyt: EVERYDAY vanillewafels 700g'])
  })
  it('gebruikt recente eigen bonnen van winkels zonder prijslijst', () => {
    const brood = (keten: string, datum: string, prijs: number) => bon(keten, datum, regel('Volkorenbrood', 2, prijs))
    const tips = tipsVoor([brood('Lidl', '2026-12-01', 2.45), brood('Delhaize', '2026-12-05', 1.95)])
    expect(opties(tips)).toEqual(['Delhaize: Volkorenbrood'])
    expect(tips[0].opties[0].minder).toBe(1)
    expect(tipsVoor([brood('Lidl', '2026-12-01', 2.45), brood('Delhaize', '2026-09-05', 1.95)])).toEqual([])
  })
})

describe('goedkoper vanaf een aantal', () => {
  const wafel = (aantal: number, vanaf: number): [Bon, Prijslijst] => [
    bon('Colruyt', '2026-12-01', regel('BONI vanille wafel 5x70g', aantal, 2.92)),
    lijst('Colruyt', { ...product('BONI', 'vanille wafel 5x70g', 2.92, 8.34, 'kg', 'Koeken'), vanaf: { aantal: vanaf, prijs: 2.5 } }),
  ]
  const zoek = ([b, l]: [Bon, Prijslijst], afgewezen: string[] = []) => tipsVoor([b], afgewezen, ['Colruyt'], [l])
  it('stelt voor om er meer te nemen', () => {
    const [tip] = zoek(wafel(1, 3))
    expect(tip.opties).toMatchObject([{ soort: 'meer', minder: 0.42, aanbod: { prijs: 2.5, vanaf: { aantal: 3 } } }])
    expect(zoek(wafel(1, 3), [optieSleutel(tip.aankoop, tip.opties[0].aanbod)])).toEqual([])
  })
  it('zwijgt als je er al genoeg neemt of als het er veel te veel zijn', () => {
    expect(zoek(wafel(3, 3))).toEqual([])
    expect(zoek(wafel(1, 24))).toEqual([])
    expect(zoek(wafel(12, 24))).toHaveLength(1)
  })
  it('rekent met de lagere prijs als je er genoeg neemt', () => {
    const [b, l] = wafel(3, 3)
    expect(laatsteAankopen([b], maakCatalogus([l]))[0].per.prijs).toBeCloseTo(8.34 * 2.5 / 2.92)
  })
})

describe('vergissingen', () => {
  const c = (naam: string, groep: string) => product('BONI', naam, 5, 10, 'kg', groep)
  const goedkoop = (merk: string, naam: string, groep: string) => product(merk, naam, 1, 2, 'kg', groep)
  it.each([
    ['geitenkaas honing 150g', 'Zuivel', 'Honing', 'ontbijtgranen-beleg-en-toasts/broodbeleg'],
    ['walnoot honing 150g', 'Zuivel', 'Honing', 'zuivel-eieren-en-boter/yoghurt'],
    ['gehakt 500g', '', 'Spinazie met gehakt', ''],
  ])('%s is geen %s', (naam, groep, ander, andereGroep) => {
    expect(tipsVoor([bon('Colruyt', '2026-12-01', regel(`BONI ${naam}`, 1, 5))], [], ['Aldi'], [lijst('Colruyt', c(naam, groep)), lijst('Aldi', goedkoop('X', ander, andereGroep))])).toEqual([])
  })
  it('stelt geen alcoholvrije versie voor', () => {
    const l = lijst('Colruyt', product('SOGNO', 'Limoncello 28% 70cl', 14, 20, 'l', 'Dranken'), product('SOGNO', 'Limoncello 0% 70cl', 7, 10, 'l', 'Dranken'))
    expect(tipsVoor([bon('Colruyt', '2026-12-01', regel('SOGNO Limoncello 28% 70cl', 1, 14))], [], ['Colruyt'], [l])).toEqual([])
  })
})

describe('per maand', () => {
  const cola = (datum: string, aantal: number) => bon('Colruyt', datum, regel('COCA-COLA Regular Original Taste 1,5L', aantal, 2.27))
  const maand = (...bonnen: Bon[]) => perMaandGekocht(bonnen, maakCatalogus([COLRUYT]), VANDAAG)
  it('telt alleen wat op twee dagen gekocht is', () => {
    expect(maand(cola('2026-12-20', 2)).size).toBe(0)
    expect(maand(cola('2026-01-20', 2), cola('2026-12-20', 2)).size).toBe(0)
  })
  it('verdeelt over de tijd sinds de eerste bon, minstens een maand', () => {
    expect([...maand(cola('2026-12-10', 2), cola('2026-12-20', 2)).values()][0]).toBeCloseTo(6, 1)
    expect([...maand(cola('2026-10-23', 2), cola('2026-12-20', 2)).values()][0]).toBeCloseTo(3, 0)
  })
  it('rekent het voordeel om naar een maand', () => {
    const [tip] = tipsVoor([cola('2026-12-20', 2)], [], ['Colruyt'])
    expect(voordeelPerMaand(tip, tip.aankoop.hoeveel * 3)).toBeCloseTo(voordeel(tip) * 3)
  })
  it('telt twee regels op dezelfde bon samen', () => {
    const b = bon('Delhaize', '2026-12-20', regel('Melk 1L', 1, 1), regel('Melk 1L', 2, 1))
    expect(laatsteAankopen([b], maakCatalogus([]))).toMatchObject([{ hoeveel: 3, per: { prijs: 1 } }])
  })
})

describe('hetzelfde artikel elders', () => {
  const nutella = bon('Colruyt', '2026-12-01', regel('NUTELLA hazelnootpasta 750g', 1, 6.99))
  const pasta = (keten: string, merk: string, per: number, kg = 0.75) => lijst(keten, product(merk, 'Hazelnootpasta', per * kg, per))
  const zoek = (...lijsten: Prijslijst[]) => tipsVoor([nutella], [], ['Colruyt', 'Aldi', 'Albert Heijn'], lijsten)

  it('verschijnt alleen als het daar goedkoper is', () => {
    expect(zoek(pasta('Aldi', 'NUTELLA', 12))).toEqual([])
    expect(zoek(pasta('Aldi', 'NUTELLA', 6.99 / 0.75))).toEqual([])
    expect(zoek(pasta('Aldi', 'NUTELLA', 8))[0].opties).toMatchObject([{ soort: 'zelfde', minder: 0.99 }])
  })
  it('geeft bij een veel lagere Nederlandse prijs een hint zonder bedrag', () => {
    const [tip] = zoek(pasta('Albert Heijn', 'NUTELLA', 6))
    expect(tip.opties).toMatchObject([{ soort: 'zelfde', minder: null }])
    expect(voordeel(tip)).toBe(0)
  })
  it('zet een hint over hetzelfde artikel boven een ander merk', () => {
    const [tip] = zoek(pasta('Aldi', 'DELINUT', 3), pasta('Albert Heijn', 'NUTELLA', 6))
    expect(tip.opties.map((o) => [o.aanbod.keten, o.soort])).toEqual([['Albert Heijn', 'zelfde'], ['Aldi', 'merk']])
  })
  it('zwijgt bij een klein verschil of een veel grotere verpakking in Nederland', () => {
    expect(zoek(pasta('Albert Heijn', 'NUTELLA', 8))).toEqual([])
    expect(zoek(pasta('Albert Heijn', 'NUTELLA', 6, 3))).toEqual([])
  })
  it('gebruikt je eigen bon van Albert Heijn in plaats van de Nederlandse prijs', () => {
    const [tip] = tipsVoor([nutella, bon('Albert Heijn', '2026-12-10', regel('Nutella hazelnootpasta 750g', 1, 5.99))], [], ['Albert Heijn'], [pasta('Albert Heijn', 'NUTELLA', 6)])
    expect(tip.opties).toMatchObject([{ soort: 'zelfde', minder: 1 }])
  })
  const soorten = (koop: string, ...elders: Product[]) =>
    tipsVoor([bon('Delhaize', '2026-12-20', regel(koop, 1, 9))], [], ['Colruyt'], [lijst('Colruyt', ...elders)]).flatMap((t) => t.opties.map((o) => `${o.soort} ${o.aanbod.naam}`))
  it('begrijpt afkortingen en noemt het een variant als één naam de soort niet zegt', () => {
    expect(soorten('AJAX allesreiniger 1,25L', product('AJAX', 'Allesr.fête fleurs lentebloem 1,25L', 3, 2.4, 'l'))).toEqual(['variant Allesr.fête fleurs lentebloem 1,25L'])
    expect(soorten('AJAX allesreiniger 1,25L', product('AJAX', 'Allesr.fête fleurs lentebloem 2,5L', 3, 1.2, 'l'))).toEqual([])
  })
  it('vergelijkt per stuk als de ene winkel per kilo rekent', () => {
    const pads = lijst('Aldi', product('DOUWE EGBERTS', 'Koffiepads dessert, 32 st.', 6.4, 0.2, 'stuk', 'koffie-en-thee/koffie'))
    const colruyt = lijst('Colruyt', product('DOUWE EGBERTS', 'Dessert pads 32st', 4.8, 21, 'kg', 'Dranken'))
    expect(tipsVoor([bon('Aldi', '2026-12-20', regel('DOUWE EGBERTS Koffiepads dessert, 32 st.', 1, 6.4))], [], ['Colruyt'], [pads, colruyt])[0].opties)
      .toMatchObject([{ soort: 'zelfde', minder: 1.6, aanbod: { per: { prijs: 0.15, maat: 'stuk' } } }])
  })
  it('stelt niets zonder suiker voor als je suiker koopt', () => {
    expect(soorten('Suiker 1kg', product('ALPRO', 'natuur zonder suikers 500g', 1, 2), product('TIENSE SUIKER', 'fijne suiker 1kg', 1.2, 1.2))).toEqual(['merk fijne suiker 1kg'])
  })
  it('ziet alcoholvrij bier niet als hetzelfde bier', () => {
    const bier = lijst('Aldi', product('JUPILER', 'Pils 0,0 %', 2, 1, 'l'))
    expect(tipsVoor([bon('Colruyt', '2026-12-01', regel('JUPILER pils 1L', 1, 3))], [], ['Aldi'], [bier])).toEqual([])
  })
})

describe('prijslijsten', () => {
  it('leest Albert Heijn, met de merken van andere winkels', () => {
    const rij = (n: string, s: string) => ({ n, l: 'wi1/x', p: 3, s })
    const uit = leesCheckjebon([{ n: 'ah', d: [rij('Coca-Cola Light', '1,5 l'), rij('AH Cola', '6 x 0,25 l'), rij('AH Pastapakket', '2 pers | 20 min')] }], 'ah', ['COCA-COLA'])
    expect(uit.map((p) => [p.merk, p.naam, p.per])).toEqual([['Coca-Cola', 'Light', { prijs: 2, maat: 'l' }], ['AH', 'Cola', { prijs: 2, maat: 'l' }]])
  })
  it('leest Jumbo, met de inhoud uit de naam', () => {
    const rij = (n: string, s = '') => ({ n, l: 'x-1', p: 3, s })
    const uit = leesCheckjebon([{ n: 'jumbo', d: [rij('Coca-Cola Light 1,5 L'), rij("Jumbo's Truffel Mayonaise 250 ml", '250 ml'), rij('Pink Lady Appels')] }], 'jumbo', ['COCA-COLA'])
    expect(uit.map((p) => [p.merk, p.naam, p.per])).toEqual([['Coca-Cola', 'Light 1,5 L', { prijs: 2, maat: 'l' }], ['Jumbo', 'Truffel Mayonaise 250 ml', { prijs: 12, maat: 'l' }]])
  })
  it('bewaren ook de prijs vanaf een aantal', () => {
    const l = lijst('Colruyt', { ...product('BONI', 'melk', 1, 1), vanaf: { aantal: 3, prijs: 0.9 } })
    expect(pakUit(JSON.parse(pakIn(l)) as Bestand)).toEqual({ ...l, producten: [{ ...l.producten[0], vanaf: { aantal: 3, prijs: 0.9 } }] })
  })
  it('leest bij Colruyt de prijs vanaf een aantal, behalve per kg', () => {
    const ruw = { LongName: 'Prei', commercialArticleNumber: '1', isPriceAvailable: true, price: { basicPrice: 2, measurementUnit: 'K', measurementUnitPrice: 2, quantityPrice: 1.8, quantityPriceQuantity: '3.0' } }
    expect(leesColruyt([ruw, { ...ruw, IsWeightArticle: true }]).map((p) => p.vanaf)).toEqual([{ aantal: 3, prijs: 1.8 }, undefined])
  })
  it('komen heel terug na inpakken', () => {
    expect(pakUit(JSON.parse(pakIn(ALDI)) as Bestand).producten).toEqual(expect.arrayContaining(ALDI.producten))
  })
  it('leest Colruyt en slaat producten zonder prijs over', () => {
    const basis = { LongName: 'BONI vanille wafel 5x70g', brand: 'BONI', commercialArticleNumber: '37956', topCategoryName: 'Koeken' }
    expect(leesColruyt([
      { ...basis, thumbNail: 'https://static.colruytgroup.com/images/200x200/std.lang.all/05/79/asset-1.jpg', isPriceAvailable: true, price: { basicPrice: 2.92, measurementUnit: 'K', measurementUnitPrice: 8.35 } },
      { ...basis, isPriceAvailable: false, price: { basicPrice: 0, measurementUnit: '', measurementUnitPrice: 0 } },
    ])).toEqual([{ id: '37956', merk: 'BONI', naam: 'vanille wafel 5x70g', inhoud: '', groep: 'Koeken', prijs: 2.92, per: { prijs: 8.35, maat: 'kg' }, foto: '05/79/asset-1' }])
  })
  it('kiest het nieuwste bestand', () => {
    expect(nieuwsteBestand('<Key>p/605/2026-12-21-08.json</Key><Key>p/605/2026-12-22-08.json</Key>')).toBe('p/605/2026-12-22-08.json')
  })
})

describe('aldi.be lezen', () => {
  const tegel = (naam: string, prijs: string) =>
    `<div class="product-tile" tabindex="0"><p data-testid="brand-name">MILSANI®</p><h2 class="x" data-testid="product-name">${naam}</h2>` +
    `<span data-testid="tag-current-price-amount">${prijs}</span><span data-testid="tag-sales-unit">6 x 50 cl</span>` +
    `<img srcSet="https://s7g10.scene7.com/is/image/aldinord/1_melk?bfc=on&amp;wid=360 360w"/><span data-testid="tag-base-price">per l<!-- --> =<!-- --> <!-- -->1.46</span><a href="https://www.aldi.be/product/melk-1.html">x</a></div>`
  it('leest naam, prijs en prijs per liter', () => {
    expect(leesTegels(tegel('Melk &amp; room', '4.39') + tegel('Zonder prijs', ''), 'zuivel/melk')).toEqual([
      { id: '/product/melk-1.html', naam: 'Melk & room', merk: 'MILSANI', groep: 'zuivel/melk', prijs: 4.39, inhoud: '6 x 50 cl', per: { prijs: 1.46, maat: 'l' }, foto: '1_melk' },
    ])
  })
  it('vindt categorieën en slaat herhalingen over', () => {
    const link = (p: string) => `<a href="https://www.aldi.be/producten/${p}.html">x</a>`
    expect(leesGroepen(link('wijn/bubbels') + link('wijn') + link('aldi-merken/milsani') + link('wijn/bubbels'))).toEqual(['wijn/bubbels'])
  })
})
