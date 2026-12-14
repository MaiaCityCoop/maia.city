// I-461: a delivery through the front door. The new version is installed under the free second name,
// asked there until it answers steadily, and only then does the pointer name it. Off until measured.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { doorKey } from '../api/door';
import { forwarding } from './door';
import { claimSlot, switchTo } from './pointer';
import { target, type Target, type Vars } from './target';
import { until } from './wait';

/** Where deliveries go through the door. Next first, live only after next was measured (I-461). */
const FRONT_DOOR: Record<Target, boolean> = { next: false, live: false };

export type Front = {
	/** The target's own database, where its pointer is. */
	open: (database: string) => Pick<Pool, 'query' | 'end'>;
	/** The door's code from the trusted checkout. */
	build: (root: string) => Promise<string>;
	request: (request: Request) => Promise<Response>;
	clock?: Parameters<typeof until>[3];
};

const doorPolicy = `import policy from './policy';
const setting=name=>({value:process.env[name],required:true});
export default {...policy,functions:{api:{name:'Maia City front door',source:'./dist/door',bundler:'none',
 env:{MAIA_DOOR_KEY:setting('MAIA_DOOR_KEY'),MAIA_DOOR:setting('MAIA_DOOR')}}}};`;

/** The door as one file, from the reviewed checkout; the same sources give the same bytes. */
export async function buildDoor(root: string) {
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
	return result.outputFiles[0].text;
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
	/** The reviewed policy for one function under this name. */
	policy: (slot: string) => string;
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

/** What the version under this name says of itself, asked as the door would ask it. */
async function servedAt(at: At, front: Front, slot: string) {
	const { env, release, realtime } = at;
	const { candidate: commit, bundle } = release;
	const url = addressOf(env, slot) + '/health?ready=1';
	const key = doorKey(realtime, env);
	const headers = forwarding({ key, origin: target(env).api }, new Request(url), {
		commit,
		bundle
	})(Date.now());
	const answer = await front.request(
		new Request(url, { headers, redirect: 'error', signal: at.signal })
	);
	const health = answer.status === 200 ? await answer.json() : null;
	return (
		health?.ready === true &&
		health.env === env &&
		health.commit === commit &&
		health.bundle === bundle
	);
}

/** The door's hash if the public address is already this door. */
async function installedDoor(at: At, front: Front) {
	const answer = await front.request(
		new Request(target(at.env).api + '/door', { redirect: 'error', signal: at.signal })
	);
	const body = answer.headers.get('content-type')?.includes('json') ? await answer.json() : null;
	return typeof body?.door === 'string' ? body.door : null;
}

async function installDoor(at: At, front: Front) {
	const code = await front.build(at.root);
	const door = createHash('sha256').update(code).digest('hex');
	if ((await installedDoor(at, front).catch(() => null)) === door) return;
	mkdirSync(join(at.work, 'dist/door'), { recursive: true });
	writeFileSync(join(at.work, 'dist/door/index.mjs'), code);
	writeFileSync(join(at.work, 'neon.ts'), doorPolicy);
	await at.deploy({ MAIA_DOOR_KEY: doorKey(at.realtime, at.env), MAIA_DOOR: door });
	await steady(at, front, async () => (await installedDoor(at, front)) === door);
	at.spent('the door itself');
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
		writeFileSync(join(work, 'neon.ts'), at.policy(slot));
		await at.deploy();
		at.spent('installation as ' + slot);
		await steady(at, front, () => servedAt(at, front, slot));
		at.spent(slot + ' answers steadily');
		await at.confirm();
		await switchTo(db, claim, release);
		at.spent('switch');
		await installDoor(at, front);
	} finally {
		await db.end();
	}
}
