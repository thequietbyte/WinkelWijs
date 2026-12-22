import { describe, expect, it } from 'vitest'
import { andereWinkel, andereWinkels, herkenAndere, teltMee } from './andere'
import type { Bon } from './bonnen'

const ikea = andereWinkel(' Ikea  Hasselt ')!
const bon = (winkel: Bon['winkel']): Bon => ({ id: 'x', datum: '2026-12-01', regels: [], winkel })

describe('andere winkels', () => {
  it('geeft dezelfde naam altijd dezelfde winkel', () => {
    expect(ikea).toEqual({ id: 'andere:ikeahasselt', naam: 'Ikea Hasselt', keten: null, adres: '' })
    expect(andereWinkel('IKEA hasselt')?.id).toBe(ikea.id)
    expect(andereWinkel(' - ')).toBeNull()
  })
  it('kent winkels van vroeger, elk één keer', () => {
    const colruyt = { id: 'node/1', naam: 'Colruyt', keten: 'Colruyt', adres: '' }
    expect(andereWinkels([bon(ikea), bon(colruyt), bon(ikea)])).toEqual([ikea])
  })
  it('herkent ze bovenaan de bon', () => {
    expect(herkenAndere('IKEA\nHasselt\nBilly 49,99', [])?.id).toBe('andere:ikea')
    expect(herkenAndere('IKEA Hasselt\nBilly', [ikea])).toBe(ikea)
    expect(herkenAndere('Krefel NV\nTV 499', [])?.naam).toBe('Krëfel')
    expect(herkenAndere('Slagerij Jan\nactiontje', [])).toBeNull()
  })
  it('telt standaard niet mee bij besparen, tenzij iemand dat kiest', () => {
    expect([teltMee('node/1', {}), teltMee(ikea.id, {}), teltMee(ikea.id, { [ikea.id]: true }), teltMee('node/1', { 'node/1': false })]).toEqual([true, false, true, false])
  })
})
