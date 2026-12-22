// Draait in de Android-app op de achtergrond, zonder scherm: PromoControle.java roept promoWacht aan.
import { vandaag } from './lib/bonnen.ts'
import { maakMelding } from './lib/melding.ts'
import type { PromoBestand } from './lib/promos.ts'
import type { WachtInvoer } from './lib/wacht.ts'

Object.assign(globalThis, {
  promoWacht: (invoer: WachtInvoer, promos: PromoBestand, gezien: string[]) => JSON.stringify(maakMelding(invoer, promos, gezien, vandaag())),
})
