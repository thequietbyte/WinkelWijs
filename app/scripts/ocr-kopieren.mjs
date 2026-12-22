// Zet de bestanden van de bonlezer (Tesseract) in public/ocr, zodat de app ze zelf aanbiedt
// en foto's van bonnetjes het toestel niet verlaten. Draait vanzelf voor `npm run dev` en `npm run build`.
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
]

mkdirSync(doel, { recursive: true })
for (const b of bestanden) copyFileSync(join(wortel, 'node_modules', b), join(doel, b.split('/').at(-1)))
