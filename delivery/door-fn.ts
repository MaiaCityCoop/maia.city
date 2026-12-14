// The front door as the public function `api` (I-461), bundled by delivery/front-door.ts.
import pg from 'pg';
import { createDoor } from './door';
import { readActive } from './pointer';

const setting = (name: string) => {
	const value = process.env[name];
	if (!value) throw Error('Missing setting ' + name);
	return value;
};
const address = (slot: string) =>
	`https://${setting('NEON_BRANCH_ID')}-${slot}${setting('NEON_FUNCTION_HOST_SUFFIX')}`;
const db = new pg.Pool({
	connectionString: setting('DATABASE_URL'),
	max: 2,
	connectionTimeoutMillis: 2_000,
	query_timeout: 2_000
});
// Postgres may close an idle connection at any time; the next read opens another.
db.on('error', () => console.error('Pointer connection lost'));

const fetchVersion = createDoor({
	key: setting('MAIA_DOOR_KEY'),
	door: setting('MAIA_DOOR'),
	origin: address('api'),
	address,
	read: () => readActive(db)
});
export default { fetch: (request: Request) => fetchVersion(request) };
