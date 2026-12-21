// Repack after updating OCR dependencies. Use a scratch folder with
// npm install --ignore-scripts tesseract.js-core@7.0.0 @tesseract.js-data/eng@1.0.0
// and run node planning/day/scan/pack.mjs <scratch>/node_modules
import { readFileSync as read,writeFileSync as write } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
const base = process.argv[2];
const core = join(base,'tesseract.js-core');
const pack = {
  code: gzipSync(read(join(core,'tesseract-core-lstm.wasm.js')),{level:9}).toString('base64'),
  english: read(join(base,'@tesseract.js-data','eng','4.0.0_best_int','eng.traineddata.gz')).toString('base64'),
};
write(new URL('./pack.json',import.meta.url),JSON.stringify(pack));
write(new URL('./LICENSE.txt',import.meta.url),read(join(core,'LICENSE')));
