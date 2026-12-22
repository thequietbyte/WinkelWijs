// Een nieuwe versie van de app verwijdert de bestanden van de vorige. Een pagina die nog openstaat, kan de
// bonlezer dan niet meer laden. Daarom herladen we zodra dat kan zonder werk kwijt te raken.

let vernieuwd = false
const bezig = new Set<string>()

const probeer = () => {
  if (vernieuwd && bezig.size === 0) location.reload()
}

/** Zolang `wat` bezig is, herladen we niet: een bon die gelezen of nagekeken wordt, staat nog nergens bewaard. */
export function zetBezig(wat: string, aan: boolean) {
  if (aan) bezig.add(wat)
  else bezig.delete(wat)
  probeer()
}

export function volgVernieuwing() {
  if (!('serviceWorker' in navigator)) return
  // Bij het allereerste bezoek neemt de service worker het ook over, maar dan is er niets veranderd.
  let eerste = !navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    vernieuwd = !eerste
    eerste = false
    probeer()
  })
}
