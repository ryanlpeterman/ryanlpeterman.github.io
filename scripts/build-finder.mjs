// client/finder.js as a string the Worker can put inside the page
// (worker/finder-client.js). Run by `npm run build` and `npm test`.
import { readFileSync, writeFileSync } from 'node:fs';
const at = (path) => new URL(`../${path}`, import.meta.url);
const source = readFileSync(at('client/finder.js'), 'utf8').split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('//')).join('\n');
if (/<\/script|<!--/i.test(source)) throw new Error('client/finder.js would end its own script tag');
writeFileSync(at('worker/finder-client.js'), `// Generated from client/finder.js by scripts/build-finder.mjs; do not edit.\nexport const FINDER_CLIENT = ${JSON.stringify(source)};\n`);
