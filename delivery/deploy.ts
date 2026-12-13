import { createHash } from 'node:crypto';
import {
	lstatSync,
	readdirSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { digest } from '../api/gates/snapshot';
import { LIVE_API_URL, LIVE_ORIGIN, NEXT_API_URL, STAGING_ORIGIN } from '../api/urls';
import { verifiedArtifact } from './artifact';

type Release = { snapshot: string; candidate: string; artifact: string };
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

// The trusted caller obtains the authorization from Live. The archive never
// supplies the expected identity, executable deployment config or runner.
export function prepareDeployment(path: string, release: Release, trustedRoot: string) {
	const { snapshot, candidate, artifact } = release;
	if (!/^[1-9][0-9]{0,18}$/.test(snapshot) || !/^[a-f0-9]{64}$/.test(artifact))
		throw Error('Missing Live authorization');
	const { files } = verifiedArtifact(path, candidate, artifact);
	for (const name of ['neon.ts', 'api/jobs.ts']) {
		if (!files.get(name)!.equals(readFileSync(join(trustedRoot, name))))
			throw Error('Unreviewed deployment config ' + name);
	}
	const bundle = sha256(files.get('dist/fn/index.mjs')!);
	const site = sha256(files.get('build/build-manifest.txt')!);
	const root = mkdtempSync(join(tmpdir(), 'maia-prepared-'));
	const cleanup = () => rmSync(root, { recursive: true, force: true });
	try {
		// No package hooks, executable migration program or candidate config. Only
		// the approved payloads and data files may leave the archive.
		for (const [name, bytes] of files) {
			if (name !== 'dist/fn/index.mjs' && !name.startsWith('build/') && !name.startsWith('db/'))
				continue;
			const target = join(root, name);
			mkdirSync(dirname(target), { recursive: true });
			writeFileSync(target, bytes, { flag: 'wx', mode: 0o400 });
		}
		return Object.freeze({ snapshot, candidate, artifact, bundle, site, root, cleanup });
	} catch (error) {
		cleanup();
		throw error;
	}
}
type Deployment = ReturnType<typeof prepareDeployment>;

// The caller supplies its trusted observation transport. No credentials or
// network access are needed for rehearsal. Only Live can accept the receipt.
export async function verifyApi(
	plan: Deployment,
	env: 'live' | 'next',
	read: (url: string) => Promise<Response>
) {
	const { candidate, bundle } = plan;
	if (env !== 'next' && env !== 'live') throw Error('Unknown deployment environment');
	const get = async (url: string) => {
		const response = await read(url);
		if (response.status !== 200 || response.redirected || (response.url && response.url !== url))
			throw Error('Invalid deployment response');
		return response;
	};
	const live = env === 'live';
	const health = await (await get((live ? LIVE_API_URL : NEXT_API_URL) + '/health?ready=1')).json();
	if (
		health?.ok !== true ||
		health.ready !== true ||
		health.env !== env ||
		health.commit !== candidate ||
		health.bundle !== bundle ||
		health.accountSystem !== live ||
		health.invariants !== 0 ||
		health.authUrl !== LIVE_API_URL
	)
		throw Error('API health mismatch');
	return get;
}

export async function verifyDeployment(
	plan: Deployment,
	env: 'live' | 'next',
	read: (url: string) => Promise<Response>
) {
	const { snapshot, candidate, artifact, bundle, site } = plan;
	const live = env === 'live';
	const get = await verifyApi(plan, env, read);
	const manifest = await get((live ? LIVE_ORIGIN : STAGING_ORIGIN) + '/build-manifest.txt');
	if (sha256(new Uint8Array(await manifest.arrayBuffer())) !== site)
		throw Error('Served site mismatch');
	return digest('deployment', [snapshot, candidate, artifact, env, bundle, site]);
}

function files(root: string): string[] {
	return readdirSync(root, { recursive: true, encoding: 'utf8' })
		.filter((name) => {
			const item = lstatSync(join(root, name));
			if (!item.isDirectory() && !item.isFile()) throw Error('Unexpected migration entry');
			return item.isFile();
		})
		.sort();
}
export function trustedMigrations(prepared: string, trusted: string) {
	const source = join(prepared, 'db'),
		installed = join(trusted, 'db');
	const names = files(source);
	if (
		names.join('\n') !== files(installed).join('\n') ||
		names.some(
			(name) => !readFileSync(join(source, name)).equals(readFileSync(join(installed, name)))
		)
	)
		throw Error('Unreviewed database payload');
}
