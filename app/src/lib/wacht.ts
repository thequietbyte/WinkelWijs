// De melding op de telefoon. Alleen in de Android-app: het Java-deel (PromoWachtPlugin) kijkt elke dag op de achtergrond
// en gebruikt daarvoor src/wacht-app.ts. De bonnen verlaten het toestel niet.
import type { Aankoop } from './tips'
import { IS_APP } from './toestel'

/** Wat de controle op de achtergrond moet weten. */
export interface WachtInvoer {
  vaak: Aankoop[]
  ketens: string[]
  afgewezen: string[]
}

export interface WachtStatus {
  aan: boolean
  /** false als deze telefoon te oud is */
  kan: boolean
}

interface PromoWacht {
  bewaar(o: { invoer: string }): Promise<void>
  gezien(o: { sleutels: string[] }): Promise<void>
  status(): Promise<WachtStatus>
  zetAan(): Promise<WachtStatus>
  zetUit(): Promise<WachtStatus>
  addListener(naam: 'open', f: () => void): Promise<unknown>
}

let plugin: Promise<{ wacht: PromoWacht }> | undefined
// In een object: een plugin van Capacitor lijkt zelf op een Promise als je ze rechtstreeks doorgeeft.
const laad = () => (plugin ??= import('@capacitor/core').then(({ registerPlugin }) => ({ wacht: registerPlugin<PromoWacht>('PromoWacht') })))

export async function geefDoor(invoer: WachtInvoer) {
  if (IS_APP) await (await laad()).wacht.bewaar({ invoer: JSON.stringify(invoer) })
}
export async function meldGezien(sleutels: string[]) {
  if (IS_APP && sleutels.length > 0) await (await laad()).wacht.gezien({ sleutels })
}
export async function wachtStatus(): Promise<WachtStatus | null> {
  return IS_APP ? (await laad()).wacht.status() : null
}
/** Vraagt zo nodig toestemming. Weigert iemand, dan blijft `aan` false. */
export async function zetWacht(aan: boolean): Promise<WachtStatus | null> {
  if (!IS_APP) return null
  const { wacht } = await laad()
  return aan ? wacht.zetAan() : wacht.zetUit()
}
/** Tik op de melding: open het scherm Promo's. */
export async function volgMelding() {
  if (IS_APP) await (await laad()).wacht.addListener('open', () => (location.hash = '#/promos'))
}
