import { expect, test } from 'bun:test';
import { existsSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import { checkDatabase, project, pullTarget } from '../delivery/neon';

const endpoint = 'ep-fixture.c-10.eu-central-1.aws.neon.tech';
const uri = `postgresql://role:fixture@${endpoint}/neondb?sslmode=require&channel_binding=require`;
const vars = [
	'NEON_BRANCH=live',
	'NEON_BRANCH_ID=br-silent-hall-bh3dqkli',
	'NEON_FUNCTION_HOST_SUFFIX=.compute.c-10.eu-central-1.aws.neon.tech',
	`DATABASE_URL_UNPOOLED=${uri}`
].join('\n');

test('only a pinned direct endpoint is accepted and TLS validation is mandatory', () => {
	expect(checkDatabase(uri, endpoint)).toBe(uri.replace('sslmode=require', 'sslmode=verify-full'));
	for (const invalid of [
		uri.replace('postgresql', 'http'),
		uri.replace('role:fixture@', ''),
		uri.replace(':fixture', ''),
		uri.replace('/neondb', '/'),
		uri.replace('/neondb', ':5555/neondb'),
		`${uri}#x`,
		`${uri}&host=other`,
		uri.replace(endpoint, 'ep-other.c-10.eu-central-1.aws.neon.tech'),
		'bad input fixture'
	])
		expect(() => checkDatabase(invalid, endpoint)).toThrow('Unexpected Neon database');
	const pooler = endpoint.replace('.c-', '-pooler.c-');
	expect(() => checkDatabase(uri.replace(endpoint, pooler), pooler)).toThrow();
});

test('pinned Live pull exposes only the API key to pull, verifies identity and cleans up', async () => {
	const calls: { file: string; args: string[]; cwd: string; env: Record<string, string> }[] = [];
	const { database: url } = await pullTarget(
		'fake-key',
		'live',
		endpoint,
		false,
		(file, args, cwd, env) => {
			calls.push({ file, args, cwd, env });
			if (args[0] === '--version') return 'neon 9.15.3\n';
			expect(statSync(cwd).mode & 0o777).toBe(0o700);
			expect(statSync(args.at(-1)!).mode & 0o777).toBe(0o600);
			writeFileSync(args.at(-1)!, vars);
			return '';
		}
	);
	expect(url).toBe(checkDatabase(uri, endpoint));
	expect(project).toBe('summer-wind-84184820');
	const cwd = calls[0].cwd;
	const env = {
		HOME: cwd,
		TMPDIR: cwd,
		PATH: '/usr/local/bin:/usr/bin:/bin',
		LANG: 'C',
		CI: 'true'
	};
	const file = '/usr/local/bin/neon';
	expect(calls).toEqual([
		{ file, cwd, args: ['--version'], env },
		{
			file,
			cwd,
			args: [
				'env',
				'pull',
				'--project-id',
				project,
				'--branch',
				'br-silent-hall-bh3dqkli',
				'--env',
				'NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX,DATABASE_URL_UNPOOLED',
				'--file',
				`${cwd}/live.env`
			],
			env: { ...env, NEON_API_KEY: 'fake-key' }
		}
	]);
	expect(existsSync(cwd)).toBe(false);
});

test('wrong CLI, branch, API, unsafe file and failed pulls leave no secret or file', async () => {
	for (const bad of [
		'version',
		'unsafe',
		'failure',
		vars.replace('=live', '=next'),
		vars.replace('br-silent', 'br-other'),
		vars.replace('compute', 'invalid'),
		vars.replace('DATABASE_URL_UNPOOLED', 'DATABASE_URL'),
		vars.replace(endpoint, 'other')
	]) {
		let dir = '';
		let pulls = 0;
		await expect(
			pullTarget('fake-key', 'live', endpoint, false, (_file, args, cwd) => {
				dir = cwd;
				if (args[0] === '--version') return bad === 'version' ? '9.15.0' : '9.15.3';
				pulls++;
				const path = args.at(-1)!;
				writeFileSync(path, bad === 'unsafe' ? vars : bad);
				if (bad === 'failure') throw Error(`fake-key ${uri}`);
				if (bad === 'unsafe') chmodSync(path, 0o644);
				return '';
			})
		).rejects.toThrow(/^Could not verify the database connection of live$/);
		expect(pulls).toBe(bad === 'version' ? 0 : 1);
		expect(existsSync(dir)).toBe(false);
	}
});
