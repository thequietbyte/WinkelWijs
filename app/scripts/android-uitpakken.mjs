// Android pakt .gz-bestanden bij het bouwen vanzelf uit en hernoemt ze. We doen het hier zelf,
// zodat de bonlezer in de app altijd weet hoe het taalbestand heet.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const gz = join(import.meta.dirname, '..', 'dist-android', 'ocr', 'nld.traineddata.gz')
writeFileSync(gz.slice(0, -3), gunzipSync(readFileSync(gz)))
rmSync(gz)
