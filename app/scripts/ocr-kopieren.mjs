// Zet de bestanden van de bonlezer (Tesseract en pdf.js) in public/ocr, zodat de app ze zelf aanbiedt
// en foto's en pdf's van bonnetjes het toestel niet verlaten. Draait vanzelf voor `npm run dev` en `npm run build`.
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const wortel = join(import.meta.dirname, '..')
const doel = join(wortel, 'public', 'ocr')
const bestanden = [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  '@tesseract.js-data/nld/4.0.0_best_int/nld.traineddata.gz',
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  // voor gescande pdf's: beelden in JBIG2- en JPEG 2000-formaat
  'pdfjs-dist/wasm/jbig2.wasm',
  'pdfjs-dist/wasm/openjpeg.wasm',
]

mkdirSync(doel, { recursive: true })
for (const b of bestanden) copyFileSync(join(wortel, 'node_modules', b), join(doel, b.split('/').at(-1)))
