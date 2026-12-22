import { maakRegels, type TekstRegel } from './bonlezer'
import { IS_APP } from './toestel'

/** Genoeg voor kleine letters, ook bij lange smalle bonnen, en licht genoeg voor een telefoon. */
export const MAX_PIXELS = 5_000_000

/**
 * Maakt een foto van een bon klaar voor tekstherkenning: verkleinen, grijs maken en
 * schaduwen wegwerken door elk punt te vergelijken met de helderheid rondom.
 */
function bereidVoor(foto: ImageBitmap | HTMLCanvasElement): HTMLCanvasElement {
  const schaal = Math.min(1, Math.sqrt(MAX_PIXELS / (foto.width * foto.height)))
  const b = Math.round(foto.width * schaal)
  const h = Math.round(foto.height * schaal)

  const canvas = document.createElement('canvas')
  canvas.width = b
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(foto, 0, 0, b, h)

  // Sterk verkleind en weer vergroot = de achtergrond zonder letters.
  const klein = document.createElement('canvas')
  klein.width = Math.max(1, Math.round(b / 40))
  klein.height = Math.max(1, Math.round(h / 40))
  const kctx = klein.getContext('2d')!
  kctx.imageSmoothingQuality = 'high'
  kctx.drawImage(canvas, 0, 0, klein.width, klein.height)
  const grond = document.createElement('canvas')
  grond.width = b
  grond.height = h
  const gctx = grond.getContext('2d', { willReadFrequently: true })!
  gctx.imageSmoothingQuality = 'high'
  gctx.drawImage(klein, 0, 0, b, h)

  const beeld = ctx.getImageData(0, 0, b, h)
  const p = beeld.data
  const a = gctx.getImageData(0, 0, b, h).data
  for (let i = 0; i < p.length; i += 4) {
    const grijs = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]
    const rondom = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]
    p[i] = p[i + 1] = p[i + 2] = Math.min(255, (grijs / Math.max(rondom, 1)) * 235)
  }
  ctx.putImageData(beeld, 0, 0)
  return canvas
}

export async function leesFoto(bestand: Blob, opVoortgang: (deel: number) => void): Promise<TekstRegel[]> {
  const foto = await createImageBitmap(bestand, { imageOrientation: 'from-image' })
  try {
    return await leesBeeld(foto, opVoortgang)
  } finally {
    foto.close()
  }
}

/** Leest de tekst op een beeld. Alles gebeurt op het toestel zelf; het beeld wordt niet verstuurd of bewaard. */
export async function leesBeeld(
  bron: ImageBitmap | HTMLCanvasElement,
  opVoortgang: (deel: number) => void,
): Promise<TekstRegel[]> {
  const beeld = bereidVoor(bron)
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const worker = await createWorker('nld', OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr',
    gzip: !IS_APP, // in de app is het taalbestand al uitgepakt
    workerBlobURL: false,
    logger: (m) => m.status === 'recognizing text' && opVoortgang(m.progress),
  })
  try {
    // Losse woorden zoeken en zelf rijen maken: op een scheve foto raakt Tesseract anders de prijskolom kwijt.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const { data } = await worker.recognize(beeld, { rotateAuto: true }, { blocks: true, text: false })
    const regels = (data.blocks ?? []).flatMap((blok) => blok.paragraphs).flatMap((par) => par.lines)
    return maakRegels(
      regels.flatMap((r) => r.words).map((w) => ({ tekst: w.text, zekerheid: w.confidence, ...w.bbox })),
    )
  } finally {
    await worker.terminate()
  }
}
