// Proef: komen bonnen en instellingen terug na een Android-back-up? node android/proef/backup.mjs oud|nieuw
// "oud": bonnen maken, back-up, app weg en opnieuw installeren op hetzelfde toestel. "nieuw": de back-up op een ander toestel terugzetten.
import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const APP = 'be.winkelwijs.app'
const APK = join(import.meta.dirname, '../app/build/outputs/apk/debug/app-debug.apk')
const KOPIE = '/tmp/backup-kopie'
const LOKAAL = 'com.android.localtransport/.LocalTransport'
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8 }).toString().trim()
const sh = (o) => adb('shell', `(${o}) 2>&1; true`)
const wacht = (ms) => new Promise((r) => setTimeout(r, ms))
const toon = (wat, o) => console.log(`--- ${wat}\n${sh(o)}`)

// Zoals een bestand dat je zelf aantikt, niet zoals de Play Store.
const installeer = () => console.log(adb('install', '-i', 'com.google.android.packageinstaller', APK))

async function js(expressie) {
  sh(`am start -W -n ${APP}/.MainActivity`)
  for (let i = 0; i < 60; i++, await wacht(1000)) {
    try {
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${sh(`pidof ${APP}`)}`)
      const pagina = (await (await fetch('http://localhost:9222/json')).json()).find((p) => p.type === 'page')
      const ws = new WebSocket(pagina.webSocketDebuggerUrl)
      await new Promise((ok, fout) => Object.assign(ws, { onopen: ok, onerror: fout }))
      const r = await new Promise((ok) => {
        ws.onmessage = (e) => ok(JSON.parse(e.data))
        ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expressie, awaitPromise: true, returnByValue: true } }))
      })
      ws.close()
      if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300))
      return r.result.result.value
    } catch (e) {
      if (i === 59) throw e
    }
  }
}
const LEES = `JSON.stringify({ bonnen: JSON.parse(localStorage['winkelwijs.bonnen.v1'] ?? '[]').length, winkel: JSON.parse(localStorage['winkelwijs.instellingen.v1'] ?? '{}').hoofdWinkelId ?? null })`
const uitslag = async (wat) => {
  await wacht(3000)
  const r = await js(LEES)
  console.log(`UITSLAG ${wat}: ${r}`)
  toon('voorkeuren', `run-as ${APP} cat shared_prefs/promo-wacht.xml`)
  toon('geplande taken', `dumpsys jobscheduler | grep -c "JOB.*${APP}"`)
  return r
}

adb('root')
adb('wait-for-device')
await wacht(3000)
toon('back-up aan', `bmgr enable true; bmgr transport ${LOKAAL}; settings put secure backup_local_transport_parameters 'is_encrypted=true'; settings put secure user_setup_complete 1`)

if (process.argv[2] === 'oud') {
  installeer()
  await js(`(async () => {
    await new Promise((r) => setTimeout(r, 1500))
    const w = (await (await fetch('/data/winkels.json')).json()).winkels.find((w) => w.keten === 'Colruyt')
    const bon = (i) => ({ id: 'b' + i, datum: '2026-12-' + String(1 + (i % 20)).padStart(2, '0'), winkel: { id: w.id, naam: w.naam, keten: w.keten, adres: w.adres }, regels: Array.from({ length: 30 }, (_, n) => ({ naam: 'BONI volle melk 1L ' + n, aantal: 1, eenheid: 'stuk', prijs: 0.99 })) })
    localStorage['winkelwijs.instellingen.v1'] = JSON.stringify({ plaatsIds: [w.plaatsId], hoofdWinkelId: w.id, extraWinkelIds: [], meetellen: {} })
    localStorage['winkelwijs.bonnen.v1'] = JSON.stringify(Array.from({ length: 200 }, (_, i) => bon(i)))
    location.hash = '#/besparen'
    location.reload()
  })()`)
  await wacht(12000)
  sh(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`)
  await js(`Capacitor.nativePromise('PromoWacht', 'zetAan', {})`)
  await uitslag('voor de back-up')
  await wacht(8000)
  sh('input keyevent HOME')
  await wacht(3000)
  toon('grootte per map', `run-as ${APP} du -sk app_webview/Default/* app_webview files shared_prefs databases no_backup | sort -n | tail -20`)
  toon('back-up', `bmgr backupnow ${APP}`)
  toon('bewaard door Android', `find /data /cache -path '*_full/${APP}*' -exec ls -la {} +`)
  const pad = sh(`find /data /cache -type d -name _full | head -1`)
  rmSync(KOPIE, { recursive: true, force: true })
  adb('pull', pad.replace(/\/_full$/, ''), KOPIE)
  console.log('kopie van', pad)
  adb('uninstall', APP)
  installeer()
  await uitslag('zelfde toestel, opnieuw geïnstalleerd')
} else {
  if (!existsSync(KOPIE)) throw new Error('Geen back-up van het oude toestel')
  // Eerst zonder iets terug te zetten: een nieuwe telefoon die je als "nieuw" instelt.
  sh('bmgr run')
  installeer()
  await uitslag('nieuw toestel, niets teruggezet bij het instellen')
  adb('uninstall', APP)
  const basis = sh('ls -d /data/data/com.android.localtransport/files /data/user_de/0/com.android.localtransport/files /cache/backup 2>/dev/null')
  toon('mappen', `find /data /cache -path '*localtransport*' -maxdepth 7; ls -la /cache/backup`)
  // De lokale opslag kent toestel 2 als een vorig toestel. De map ligt waar het oude toestel ze had.
  const doel = sh(`d=$(find /data /cache -type d -name 1 -path '*backup*' | head -1); echo $d`)
  console.log('doelmap', doel, 'basis', basis)
  const vorig = doel.replace(/\/1$/, '/2')
  adb('push', KOPIE, vorig)
  sh(`chown -R $(stat -c %u:%g ${doel}) ${vorig}; restorecon -R ${vorig}; chmod -R u+rwX ${vorig}`)
  toon('beschikbare back-ups', 'bmgr list sets')
  // Dit doet de instelwizard ook: alles terugzetten terwijl de app er nog niet is.
  toon('terugzetten', 'bmgr restore 2')
  installeer()
  await uitslag('nieuw toestel, teruggezet bij het instellen, app daarna met de hand geïnstalleerd')
}
toon('logboek', `logcat -d | grep -iE "BackupManager|PFTBT|RestoreSession|FullRestore|RestoreEngine|LocalTransport" | grep -iE "${APP}|error|quota|ancest|restoreAtInstall|fail|signature" | tail -40`)
process.exit(0)
