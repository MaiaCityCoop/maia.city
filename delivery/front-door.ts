// I-461: a delivery through the front door. The new version is installed under the free second name,
// asked there until it answers steadily, and only then does the pointer name it. Off until measured.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { ANSWERED, doorKey, keyId, REFUSED } from '../api/door';
import { forwarding } from './door';
import { claimSlot, switchTo } from './pointer';
import { target, type Target, type Vars } from './target';
import { until } from './wait';

/** Where deliveries go through the door. Next first, live only after next was measured (I-461). */
const FRONT_DOOR: Record<Target, boolean> = { next: false, live: false };

export type DoorParts = { code: string; services: string };
export type Front = {
	/** The target's own database, where its pointer is. */
	open: (database: string) => Pick<Pool, 'query' | 'end'>;
	/** The door from the trusted checkout: its code, and what is installed with it (its schedule). */
	build: (root: string) => Promise<DoorParts>;
	request: (request: Request) => Promise<Response>;
	clock?: Parameters<typeof until>[3];
};

const doorPolicy = `import policy from './policy';
const setting=name=>({value:process.env[name],required:true});
export default {...policy,functions:{api:{name:'Maia City front door',source:'./dist/door',bundler:'none',
 env:{MAIA_DOOR_KEY:setting('MAIA_DOOR_KEY'),MAIA_DOOR:setting('MAIA_DOOR')}}}};`;

/** The door as one file, from the reviewed checkout; the same sources give the same bytes. */
export async function buildDoor(root: string): Promise<DoorParts> {
	const { build } = await import('esbuild');
	const result = await build({
		absWorkingDir: root,
		entryPoints: ['delivery/door-fn.ts'],
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'node',
		target: 'node24',
		external: ['pg-native'],
		banner: {
			js: "import{createRequire as ___cr}from'module';const require=___cr(import.meta.url);"
		},
		logLevel: 'silent'
	});
	// Everything the policy installs besides its functions: above all the schedule.
	const { functions: _, ...services } = (await import(join(root, 'neon.ts'))).default;
	return { code: result.outputFiles[0].text, services: JSON.stringify(services) };
}

/** The front door of this environment, or nothing while its deliveries go straight to `api`. */
export const frontOf = (env: Target): Front | undefined =>
	FRONT_DOOR[env]
		? {
				open: (connectionString) =>
					new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 }),
				build: buildDoor,
				request: (request) =>
					fetch(request, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]) })
			}
		: undefined;

type At = {
	env: Target;
	release: { snapshot: string; candidate: string; bundle: string };
	root: string;
	work: string;
	database: string;
	realtime: string;
	signal: AbortSignal;
	/** The reviewed policy for one function under this name, or for the API as `api` itself. */
	policy: (slot?: string) => string;
	/** Runs the pinned Neon CLI on the policy in the workspace. */
	deploy: (vars?: Vars) => Promise<unknown>;
	/** Asks Live again whether this release may still change anything. */
	confirm: () => Promise<void>;
	spent: (phase: string) => void;
};

const addressOf = (env: Target, slot: string) => {
	const { api, branch } = target(env);
	return api.replace(branch + '-api.', `${branch}-${slot}.`);
};

const says = async (answer: Response) =>
	answer.headers.get('content-type')?.includes('json') ? await answer.json() : null;

/**
 * Whether the version under this name may be switched on: asked as the door asks, it is this
 * release, and asked without a proof it answers nothing. One that answers anybody is not guarded.
 */
async function servedAt(at: At, front: Front, slot: string) {
	const { env, release, realtime } = at;
	const { candidate: commit, bundle } = release;
	const url = addressOf(env, slot) + '/health?ready=1';
	const key = doorKey(realtime, env);
	const signed = forwarding({ key, origin: target(env).api }, new Request(url), { commit, bundle });
	const ask = (headers: HeadersInit) =>
		front.request(new Request(url, { headers, redirect: 'error', signal: at.signal }));
	const [answer, unsigned] = await Promise.all([ask(signed(Date.now())), ask({})]);
	const health = answer.status === 200 ? await says(answer) : null;
	return (
		unsigned.status === 421 &&
		unsigned.headers.has(REFUSED) &&
		answer.headers.get(ANSWERED) === bundle &&
		isRelease(health, at)
	);
}
const isRelease = (
	health: { ready?: unknown; env?: unknown; commit?: unknown; bundle?: unknown } | null,
	{ env, release }: At
) =>
	health?.ready === true &&
	health.env === env &&
	health.commit === release.candidate &&
	health.bundle === release.bundle;

const askPublic = (at: At, front: Front, path: string) =>
	front.request(new Request(target(at.env).api + path, { redirect: 'error', signal: at.signal }));
/** The door at the public address: what it is made of and its key's name; null if it is none. */
async function installedDoor(at: At, front: Front): Promise<{ door: string; key: string } | null> {
	const answer = await askPublic(at, front, '/door');
	const body = await says(answer);
	if (typeof body?.door === 'string') return { door: body.door, key: String(body.key) };
	if (answer.status === 404) return null;
	throw Error('Public address does not answer');
}

/** The door is the same only if its code, its key and its schedule are. */
const doorHash = ({ code, services }: DoorParts, key: string) =>
	createHash('sha256')
		.update(JSON.stringify([code, services, doorPolicy, keyId(key)]))
		.digest('hex');

async function installDoor(at: At, front: Front, parts: DoorParts) {
	const key = doorKey(at.realtime, at.env);
	const door = doorHash(parts, key);
	if ((await installedDoor(at, front).catch(() => null))?.door === door) return;
	mkdirSync(join(at.work, 'dist/door'), { recursive: true });
	writeFileSync(join(at.work, 'dist/door/index.mjs'), parts.code);
	writeFileSync(join(at.work, 'neon.ts'), doorPolicy);
	await at.deploy({ MAIA_DOOR_KEY: key, MAIA_DOOR: door });
	await steady(at, front, async () => (await installedDoor(at, front))?.door === door);
	at.spent('the door itself');
}

/**
 * After a change of the Realtime secret the door and the next version hold different keys, and
 * neither order of installing them has an answer for everyone. So this release first becomes `api`
 * itself, as without a door. It needs no key, and the door then takes over from it.
 */
async function withoutDoor(at: At, front: Front) {
	writeFileSync(join(at.work, 'neon.ts'), at.policy());
	await at.deploy();
	await steady(at, front, async () => {
		if (await installedDoor(at, front)) return false;
		return isRelease(await says(await askPublic(at, front, '/health?ready=1')), at);
	});
	at.spent('the API without a door, for a new key');
}

/** Five right answers in a row, half a second apart. Any other answer starts the row again. */
function steady(at: At, front: Front, look: () => Promise<boolean>) {
	let row = 0;
	return until(
		async () => {
			at.signal.throwIfAborted();
			row = (await look().catch(() => false)) ? row + 1 : 0;
			return row >= 5 || undefined;
		},
		240_000,
		500,
		front.clock
	);
}

/** Installs, checks and switches. Until the last step nobody is sent to the new version. */
export async function deployBehindDoor(at: At, front: Front) {
	const { release, work } = at;
	const db = front.open(at.database);
	try {
		const claim = crypto.randomUUID();
		const slot = await claimSlot(db, claim);
		const parts = await front.build(at.root);
		// What does not answer is treated as a door with another key: that way always works.
		const there = await installedDoor(at, front).catch(() => ({ door: '', key: '' }));
		const sameKey = there?.key === keyId(doorKey(at.realtime, at.env));
		if (there && !sameKey) await withoutDoor(at, front);
		writeFileSync(join(work, 'neon.ts'), at.policy(slot));
		await at.deploy();
		at.spent('installation as ' + slot);
		await steady(at, front, () => servedAt(at, front, slot));
		at.spent(slot + ' answers steadily');
		await at.confirm();
		await switchTo(db, claim, release, sameKey);
		at.spent('switch');
		await installDoor(at, front, parts);
	} finally {
		await db.end();
	}
}
