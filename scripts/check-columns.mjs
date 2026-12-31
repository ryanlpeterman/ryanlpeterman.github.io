// The live log's columns (wrangler's JSON on stdin) against those the Worker
// writes. Run by scripts/deploy.sh.
import { readFileSync } from 'node:fs';
import { COLUMNS } from '../worker/log.js';
const have = JSON.parse(readFileSync(0, 'utf8'))[0].results.map((r) => r.name);
const missing = COLUMNS.filter((c) => !have.includes(c));
if (missing.length) {
  console.error(`deploy: the live events table has no ${missing.join(', ')}; add it first (worker/schema.sql): ALTER TABLE events ADD COLUMN …`);
  process.exit(1);
}
console.log(`deploy: the live events table has all ${COLUMNS.length} columns`);
