// Verschillen tussen de website en de Android-app (gebouwd met `npm run android`).
// IS_APP ligt bij het bouwen vast, zodat de website niets van Capacitor meekrijgt.

export const IS_APP = import.meta.env.MODE === 'android'

const SITE = 'https://winkelwijs.pages.dev'
const MAX_WACHT = 8000

/**
 * Haalt winkels of prijzen op. De app bevat een kopie, maar die is zo oud als de app zelf. Daarom vraagt ze eerst
 * de site, dan wat ze daar de vorige keer kreeg en pas dan de eigen kopie. Zo werkt ze ook zonder internet.
 */
export async function haalGegevens(pad: string, opties: { signal?: AbortSignal } = {}): Promise<Response> {
  if (!IS_APP) return fetch(pad, opties)
  const adres = SITE + pad
  const bewaard = await caches.open('gegevens').catch(() => null)
  try {
    const grens = AbortSignal.timeout(MAX_WACHT)
    const signal = opties.signal ? AbortSignal.any([opties.signal, grens]) : grens
    const r = await fetch(adres, { signal })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const inhoud = await r.blob() // helemaal binnen, anders bewaren we een half bestand
    await bewaard?.put(adres, new Response(inhoud)).catch(() => {})
    return new Response(inhoud)
  } catch (e) {
    if (opties.signal?.aborted) throw e
    return (await bewaard?.match(adres)) ?? fetch(pad, opties)
  }
}

/** Terugknop van Android: een scherm terug, of op het eerste scherm de app naar de achtergrond. */
export async function volgTerugknop() {
  if (!IS_APP) return
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) history.back()
    else void App.minimizeApp()
  })
}

/** Kleur van de klok en iconen bovenaan het toestel; de kop van de app loopt eronder door. */
export async function zetStatusbalk(kop: 'donker' | 'licht') {
  if (!IS_APP) return
  const { SystemBars, SystemBarsStyle, SystemBarType } = await import('@capacitor/core')
  await SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: kop === 'donker' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
}
