import { getDocument, GlobalWorkerOptions, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { maakRegels, type TekstRegel, type Woord } from './bonlezer'
import { leesBeeld, MAX_PIXELS } from './ocr'

GlobalWorkerOptions.workerSrc = '/ocr/pdf.worker.min.mjs'

const RE_BEDRAG = /\d[.,]\d{2}(?!\d)/

/** Tekst die echt in de pdf zit (digitale kassabon), met de plaats op de pagina. */
async function paginaTekst(pagina: PDFPageProxy): Promise<TekstRegel[]> {
  const beeld = pagina.getViewport({ scale: 1 })
  const { items } = await pagina.getTextContent()
  const woorden = items.flatMap((item): Woord[] => {
    if (!('str' in item) || item.str.trim() === '') return []
    const [x, y] = [item.transform[4], item.transform[5]] as [number, number]
    const [ax, ay] = beeld.convertToViewportPoint(x, y)
    const [bx, by] = beeld.convertToViewportPoint(x + item.width, y + item.height)
    return [
      {
        tekst: item.str.trim(),
        zekerheid: 100,
        x0: Math.min(ax, bx),
        x1: Math.max(ax, bx),
        y0: Math.min(ay, by),
        y1: Math.max(ay, by),
      },
    ]
  })
  return maakRegels(woorden)
}

/** Tekent een pagina als beeld, voor pdf's die eigenlijk een scan of foto zijn. */
async function paginaBeeld(pagina: PDFPageProxy): Promise<HTMLCanvasElement> {
  const maat = pagina.getViewport({ scale: 1 })
  const viewport = pagina.getViewport({ scale: Math.min(6, Math.sqrt(MAX_PIXELS / (maat.width * maat.height))) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  await pagina.render({ canvas, viewport }).promise
  return canvas
}

/** Leest een kassabon in pdf-formaat. Alle pagina's samen vormen één bon. */
export async function leesPdf(bestand: Blob, opVoortgang: (deel: number) => void): Promise<TekstRegel[]> {
  const taak = getDocument({ data: await bestand.arrayBuffer(), wasmUrl: '/ocr/' })
  try {
    const pdf = await taak.promise
    const paginas = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)))
    const tekst = (await Promise.all(paginas.map(paginaTekst))).flat()
    if (tekst.some((r) => RE_BEDRAG.test(r.tekst))) return tekst

    const gelezen: TekstRegel[] = []
    for (const [i, pagina] of paginas.entries()) {
      gelezen.push(...(await leesBeeld(await paginaBeeld(pagina), (deel) => opVoortgang((i + deel) / paginas.length))))
    }
    return gelezen
  } finally {
    await taak.destroy()
  }
}
