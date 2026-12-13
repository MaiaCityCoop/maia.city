import { execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { LIVE_API_URL } from '../api/urls';

export const project = 'summer-wind-84184820';
const branch = new URL(LIVE_API_URL).hostname.split('-api.')[0];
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

type Command = (file: string, args: string[], cwd: string, env: Record<string, string>) => string;
const execute: Command = (file, args, cwd, env) =>
	execFileSync(file, args, {
		cwd,
		env,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
		timeout: 60000,
		killSignal: 'SIGKILL'
	});

// Pin project and branch independently of any local CLI context. The caller
// supplies the trusted endpoint separately from the credentials being checked.
export function pullLive(key: string, expected: string, run: Command = execute): string {
	if (!key.trim() || !expected) throw Error('Missing Live connection settings');
	const work = mkdtempSync(join(tmpdir(), 'maia-neon-'));
	try {
		const env = {
			HOME: work,
			TMPDIR: work,
			PATH: '/usr/local/bin:/usr/bin:/bin',
			LANG: 'C',
			CI: 'true'
		};
		if (!/^(?:neon(?:ctl)?\s+)?9\.15\.3$/.test(run(cli, ['--version'], work, env).trim()))
			throw Error('Unexpected Neon CLI');
		const file = join(work, 'live.env');
		writeFileSync(file, '', { flag: 'wx', mode: 0o600 });
		run(
			cli,
			[
				'env',
				'pull',
				'--project-id',
				project,
				'--branch',
				branch,
				'--env',
				'NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX,DATABASE_URL_UNPOOLED',
				'--file',
				file
			],
			work,
			{ ...env, NEON_API_KEY: key }
		);
		const stat = lstatSync(file);
		if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.nlink !== 1)
			throw Error('Unexpected environment file');
		const vars = parseEnv(readFileSync(file, 'utf8'));
		if (
			vars.NEON_BRANCH !== 'live' ||
			vars.NEON_BRANCH_ID !== branch ||
			`https://${branch}-api${vars.NEON_FUNCTION_HOST_SUFFIX}` !== LIVE_API_URL
		)
			throw Error('Neon branch identity mismatch');
		return checkDatabase(vars.DATABASE_URL_UNPOOLED ?? '', expected);
	} catch {
		// Subprocess errors may contain the entire environment or command output.
		throw Error('Could not verify Live database connection');
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}
