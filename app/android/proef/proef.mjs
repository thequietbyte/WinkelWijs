// Probeert de debug-APK uit op een aangesloten toestel of emulator: node android/proef/proef.mjs
// Bestuurt de schermen via de ontwikkelaarspoort van de WebView. Schermafdrukken komen in android/proef/uit.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const APP = 'be.winkelwijs.app'
const HIER = import.meta.dirname
const APK = join(HIER, '../app/build/outputs/apk/debug/app-debug.apk')
mkdirSync(join(HIER, 'uit'), { recursive: true })

const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8 })
const sh = (opdracht) => adb('shell', `(${opdracht}) 2>/dev/null`).toString().trim()
const wacht = (ms) => new Promise((r) => setTimeout(r, ms))
async function tot(wat, test, max = 60_000) {
  for (const eind = Date.now() + max; Date.now() < eind; await wacht(500)) {
    const r = await Promise.resolve().then(test).catch(() => false)
    if (r) return console.log(`✓ ${wat}`), r
  }
  foto('mislukt')
  console.error('Op het scherm:', voorgrond())
  console.error(sh('dumpsys activity activities | grep -E "^ *\\* (Task|Hist)" | head -20; true'))
  console.error(sh(`logcat -d | grep -E "Capacitor|chromium|AndroidRuntime" | tail -60`))
  throw new Error(`Mislukt: ${wat}`)
}
const foto = (naam) => writeFileSync(join(HIER, 'uit', `${naam}.png`), adb('exec-out', 'screencap', '-p'))
const voorgrond = () => sh('dumpsys activity activities | grep -E "ResumedActivity" | head -1; true')

/** Tikt op iets buiten de app (een vraag of melding van Android) waarvan de tekst past. */
function tikOp(patroon) {
  const xml = sh('uiautomator dump /data/local/tmp/ui.xml >/dev/null; cat /data/local/tmp/ui.xml')
  const knoop = [...xml.matchAll(/text="([^"]*)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].find((m) => patroon.test(m[1]))
  if (!knoop) return false
  const [x1, y1, x2, y2] = knoop.slice(2).map(Number)
  sh(`input tap ${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`)
  return true
}

let ws, nr
const lopend = new Map()
async function verbind() {
  const pid = sh(`pidof ${APP}`)
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`)
  const pagina = (await (await fetch('http://localhost:9222/json')).json()).find((p) => p.type === 'page')
  ws = new WebSocket(pagina.webSocketDebuggerUrl)
  await new Promise((ok, fout) => Object.assign(ws, { onopen: ok, onerror: fout }))
  nr = 0
  ws.onmessage = (e) => {
    const { id, result, error } = JSON.parse(e.data)
    lopend.get(id)?.(error ? { error } : result)
  }
  return true
}
const cdp = (method, params = {}) =>
  new Promise((ok) => {
    lopend.set(++nr, ok)
    ws.send(JSON.stringify({ id: nr, method, params }))
  })
async function js(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const tekst = () => js('document.body.innerText')
const klik = (kiezer, woord = '') =>
  js(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(kiezer)})].find((e) => e.textContent.includes(${JSON.stringify(woord)})); if (!el) throw new Error('Niet gevonden: ${kiezer} ${woord}'); el.click() })()`)

adb('install', '-r', APK)
// Het welkomstscherm van een nieuwe Chrome vangt de terugknop op; op een echte telefoon is dat allang voorbij.
sh('echo "chrome --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line')
sh('am set-debug-app --persistent com.android.chrome')
const start = () => sh(`am start -W -n ${APP}/.MainActivity`)
start()
await tot('de app start', verbind)
await tot('eerste scherm', async () => (await tekst()).includes('Beringen'))
await wacht(1500)
foto('1-plaatsen')

await klik('label', 'Beringen')
await klik('button', 'Verder')
await tot('winkels geladen', async () => (await tekst()).includes('Colruyt'))
// Een pas gestarte emulator heeft soms nog geen internet. De app vraagt de winkels één keer, dus dan opnieuw openen.
const vanSite = () => js(`caches.open('gegevens').then((c) => c.match('https://winkelwijs.pages.dev/data/winkels.json')).then((r) => !!r)`)
await tot('winkels komen van de site', async () => {
  for (let i = 0; i < 20; i++, await wacht(500)) if (await vanSite()) return true
  await js('location.reload()')
  await wacht(2000)
  return false
}, 180_000)
await tot('winkels staan er', async () => (await tekst()).includes('Colruyt'))
await klik('label', 'ALDI').catch(() => klik('label', 'Aldi'))
await klik('button', 'Klaar')
await tot('uitgaven', () => js(`location.hash.includes('uitgaven')`))
await wacht(1000)
foto('2-uitgaven')

for (const soort of ['png', 'pdf']) {
  await klik('a', 'Scan')
  await tot('scanscherm', async () => (await tekst()).includes('Bonnetje scannen'))
  adb('push', join(HIER, `bon.${soort}`), `/data/local/tmp/bon.${soort}`)
  sh(`chmod 644 /data/local/tmp/bon.${soort}; run-as ${APP} cp /data/local/tmp/bon.${soort} cache/`)
  const { root } = await cdp('DOM.getDocument')
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[multiple]' })
  await cdp('DOM.setFileInputFiles', { nodeId, files: [`/data/data/${APP}/cache/bon.${soort}`] })
  await tot(`bon.${soort} gelezen`, () => js(`location.hash === '#/controle' && [...document.querySelectorAll('input')].some((i) => /volle melk/i.test(i.value))`), 120_000)
  await wacht(1000)
  foto(`3-gelezen-${soort}`)
  await klik('button', 'Bon bewaren')
  await tot(`bon.${soort} bewaard`, () => js(`location.hash.startsWith('#/bon/')`))
}

await klik('a', 'Besparen')
await wacht(3000)
foto('4-besparen')
console.log((await tekst()).slice(0, 600))
if (await js(`!!document.querySelector('a[target=_blank]')`)) {
  await klik('a[target=_blank]')
  await tot('winkelpagina opent buiten de app', () => !voorgrond().includes(APP))
  // Terug via het startscherm: Chrome zelf hapert op een emulator zonder echte videokaart en mist dan de terugknop.
  await wacht(3000)
  sh('input keyevent HOME')
  await wacht(1500)
  await tot('app-icoon brengt je terug in de app', async () => {
    sh(`monkey -p ${APP} -c android.intent.category.LAUNCHER 1`)
    await wacht(1500)
    return voorgrond().includes(APP)
  })
  if (!(await js('location.hash')).includes('besparen')) throw new Error('De app is haar scherm kwijt')
}

await klik('a', 'Promo')
await tot('promo’s geladen', async () => /geen promo|je koopt vaak/i.test(await tekst()) || js(`!!document.querySelector('.promokaart')`))
await klik('.schakel')
await tot('Android vraagt toestemming voor meldingen', () => tikOp(/^(Allow|Toestaan)$/))
await tot('melding staat aan', () => js(`document.querySelector('.schakel').checked`))
await wacht(500)
foto('4-promos')
// Doe alsof iets wat nu bij Aldi in promotie is, al twee keer gekocht is. Niet via het scherm Promo's, want wat je daar ziet wordt niet meer gemeld.
await js(`location.hash = '#/uitgaven'`)
const gekocht = await js(`(async () => {
  const r = (await (await caches.open('gegevens')).match('https://winkelwijs.pages.dev/data/promos.json')) ?? (await fetch('/data/promos.json'))
  const nu = new Date().toISOString().slice(0, 10)
  const p = (await r.json()).winkels.Aldi.promos.find((p) => p.label && p.begin <= nu && (!p.einde || p.einde >= nu))
  const naam = (p.merk + ' ' + p.naam).trim()
  const bonnen = JSON.parse(localStorage['winkelwijs.bonnen.v1'])
  const winkel = { id: 'proef', naam: 'ALDI', keten: 'Aldi', adres: '' }
  for (const dag of ['01', '08']) bonnen.push({ id: 'proef' + dag, winkel, datum: '2026-01-' + dag, regels: [{ naam, aantal: 1, eenheid: 'stuk', prijs: p.prijs }] })
  localStorage['winkelwijs.bonnen.v1'] = JSON.stringify(bonnen)
  return naam
})()`)
console.log('In promotie:', gekocht)
await js('location.reload()')
await tot('teller bij Promo’s', () => js(`!!document.querySelector('.teller')`))
await wacht(500)
await js(`Capacitor.Plugins.PromoWacht?.kijkNu() ?? Capacitor.nativePromise('PromoWacht', 'kijkNu', {})`)
sh('input keyevent HOME')
await tot('melding verschijnt', () => /vaak koopt/.test(sh(`dumpsys notification --noredact | grep -A 40 "pkg=${APP}"`)))
sh('cmd statusbar expand-notifications')
await wacht(2000)
foto('4-melding')
await tot('tik op de melding opent Promo’s', async () => {
  tikOp(/vaak koopt/)
  await wacht(1500)
  return voorgrond().includes(APP) && (await js('location.hash')) === '#/promos'
})
await tot('promo staat op het scherm', () => js(`!!document.querySelector('.promokaart')`))
await wacht(1500)
foto('4-promokaart')

await klik('a', 'Scan')
await wacht(1000)
foto('5-scan')
await klik('button', 'Foto maken')
await tot('camera opent', () => /camera/i.test(voorgrond()))
await wacht(3000)
foto('6-camera')
sh('input keyevent BACK')
await tot('terug van de camera', () => voorgrond().includes(APP))

await tot('terugknop gaat een scherm terug', async () => {
  const voor = await js('location.hash')
  sh('input keyevent BACK')
  await wacht(1000)
  return voorgrond().includes(APP) && (await js('location.hash')) !== voor
})
await tot('terugknop sluit de app op het eerste scherm', async () => {
  sh('input keyevent BACK')
  await wacht(700)
  return !voorgrond().includes(APP)
})

sh(`am force-stop ${APP}`)
sh('svc wifi disable; svc data disable')
start()
await tot('herstart zonder internet', verbind)
await tot('bonnen zijn bewaard', async () => (await tekst()).includes('11,86'))
await klik('a', 'Winkels')
await tot('winkels zonder internet', async () => /aldi/i.test(await tekst()))
foto('7-zonder-internet')
sh('svc wifi enable; svc data enable')
if (sh('logcat -d -b crash').includes(APP)) throw new Error('De app is gecrasht')
console.log('Alles gelukt')
process.exit(0)
