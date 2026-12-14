import { execFile } from 'node:child_process';
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv, promisify } from 'node:util';
import { target, type Target } from './target';

export const project = 'summer-wind-84184820';
const cli = '/usr/local/bin/neon';

export function checkDatabase(value: string, expected: string) {
	if (!URL.canParse(value)) throw Error('Unexpected Neon database');
	const url = new URL(value);
	if (
		!['postgresql:', 'postgres:'].includes(url.protocol) ||
		!url.username ||
		!url.password ||
		!/^ep-[a-z0-9-]+\.c-\d+\.eu-central-1\.aws\.neon\.tech$/.test(url.hostname) ||
		url.hostname.includes('-pooler.') ||
		url.hostname !== expected ||
		!url.pathname.slice(1) ||
		(url.port && url.port !== '5432') ||
		url.hash ||
		[...url.searchParams.keys()].some((k) => !['sslmode', 'channel_binding'].includes(k))
	)
		throw Error('Unexpected Neon database');
	url.searchParams.set('sslmode', 'verify-full');
	return url.toString();
}

type Reply = string | Promise<string>;
type Command = (file: string, args: string[], cwd: string, env: Record<string, string>) => Reply;
// Not the synchronous call: a delivery to next pulls two branches at once.
const execute: Command = async (file, args, cwd, env) =>
	(await promisify(execFile)(file, args, { cwd, env, timeout: 60000, killSignal: 'SIGKILL' }))
		.stdout;

// Use one identity check for the coordinator and both deployment targets.
// Only the deployment host needs the Realtime secret.
export async function pullBranch(
	work: string,
	env: Target,
	expected: string,
	deploy: boolean,
	run: (args: string[]) => Reply
) {
	const { branch, api } = target(env);
	const dest = ['--project-id', project, '--branch', branch];
	const file = join(work, env + '.env');
	const fields = 'NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX,DATABASE_URL_UNPOOLED';
	writeFileSync(file, '', { flag: 'wx', mode: 0o600 });
	try {
		await run([
			'env',
			'pull',
			...dest,
			'--env',
			deploy ? fields + ',NEON_REALTIME_SECRET' : fields,
			'--file',
			file
		]);
		const stat = lstatSync(file);
		if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.nlink !== 1)
			throw Error('Unexpected environment file');
		const vars = parseEnv(readFileSync(file, 'utf8'));
		if (
			vars.NEON_BRANCH !== env ||
			vars.NEON_BRANCH_ID !== branch ||
			'https://' + branch + '-api' + vars.NEON_FUNCTION_HOST_SUFFIX !== api
		)
			throw Error('Neon branch identity mismatch');
		return {
			dest,
			database: checkDatabase(vars.DATABASE_URL_UNPOOLED ?? '', expected),
			realtime: deploy ? vars.NEON_REALTIME_SECRET : undefined
		};
	} finally {
		rmSync(file, { force: true });
	}
}
export type Branch = Awaited<ReturnType<typeof pullBranch>>;

export function verifyCli(version: string) {
	if (!/^(?:neon(?:ctl)?\s+)?9\.15\.3$/.test(version.trim())) throw Error('Unexpected Neon CLI');
}

// Pin project and branch independently of any local CLI context. The caller
// supplies the trusted endpoint separately from the credentials being checked.
// One pull per branch: a delivery to live reads Live and deploys it with the same answer.
export async function pullTarget(
	key: string,
	env: Target,
	expected: string,
	deploy: boolean,
	run: Command = execute
) {
	if (!key.trim() || !expected) throw Error('Missing connection settings for ' + env);
	const work = mkdtempSync(join(tmpdir(), 'maia-neon-'));
	try {
		const vars = {
			HOME: work,
			TMPDIR: work,
			PATH: '/usr/local/bin:/usr/bin:/bin',
			LANG: 'C',
			CI: 'true'
		};
		verifyCli(await run(cli, ['--version'], work, vars));
		return await pullBranch(work, env, expected, deploy, (args) =>
			run(cli, args, work, { ...vars, NEON_API_KEY: key })
		);
	} catch {
		// Subprocess errors may contain the entire environment or command output.
		throw Error('Could not verify the database connection of ' + env);
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}
