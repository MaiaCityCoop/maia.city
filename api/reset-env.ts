// Resets an environment's data to the seed (role overrides). Never live.
import { readFile } from 'node:fs/promises';
import { config } from './config';
import { getAdapters } from './adapters';

if (config.isAccountSystem || config.env === 'live') {
	console.error('Refusing to reset live.');
	process.exit(1);
}
const { db } = getAdapters();
await db.query('TRUNCATE artifact, trace, blob, ref, member');
await db.query(await readFile(new URL('../db/seed.sql', import.meta.url), 'utf8'));
console.log(`${config.env}: data reset to seed`);
await db.pool.end();
