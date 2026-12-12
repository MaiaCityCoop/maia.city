// I-188: one door to every secret. credential() reads a secret at call time through the one env
// reader and nothing else in api or src names or asks for one; the measure behind G-221 finds every
// way around that on a throwaway tree, and none in this repository.
import { scannerCount } from './helpers/measure';
import { afterEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
// config reads this environment's API URL when it loads; a test run has none of its own.
process.env.API_URL ??= 'http://localhost:8787';
const { credential, requiredCredential, SECRETS } = await import('../api/services');

const ROOT = resolve(import.meta.dir, '..');
const measure = (cwd = ROOT) => {
	const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch/secrets-outside-gateway.ts')], { cwd });
	return { count: scannerCount(r), log: r.stderr.toString() };
};

describe('credential(): the one door', () => {
	const before = process.env[SECRETS.supadata.env];
	afterEach(() => {
		if (before === undefined) delete process.env[SECRETS.supadata.env];
		else process.env[SECRETS.supadata.env] = before;
	});

	test('reads the secret when asked, so a key set later is seen on the next call', () => {
		delete process.env[SECRETS.supadata.env];
		expect(credential('supadata')).toBe('');
		process.env[SECRETS.supadata.env] = 'made-up-value-for-this-test';
		expect(credential('supadata')).toBe('made-up-value-for-this-test');
	});

	test('a missing required secret names its variable, never a value', () => {
		delete process.env[SECRETS.supadata.env];
		expect(() => requiredCredential('supadata')).toThrow(
			`Missing required env var ${SECRETS.supadata.env}`
		);
	});

	test('every secret has exactly the owners that exist and hosts that are names', () => {
		for (const [name, s] of Object.entries(SECRETS)) {
			expect(s.owners.length, name).toBeGreaterThan(0);
			for (const o of s.owners)
				expect(Bun.file(join(ROOT, o)).size, `${name}: ${o}`).toBeGreaterThan(0);
			for (const h of s.hosts) expect(h, name).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
		}
	});
});

describe('G-221: nothing goes around the door', () => {
	test('a named secret, a stranger asking, a direct env read and a script naming a secret it does not own are each found', () => {
		const dir = mkdtempSync(join(tmpdir(), 'i188-'));
		const files: Record<string, string> = {
			// The measure imports the real registry from the tree it runs in.
			'api/services/registry.ts': `export const SECRETS = { zernio: { env: 'ZERNIO_API_KEY', owners: ['api/zernio.ts', 'scripts/zernio-webhook.ts'], hosts: [] } } as const;\n`,
			'api/zernio.ts': "const key = credential('zernio');\n",
			'api/ops/a.ts':
				'const k = process.env.ZERNIO_API_KEY;\n// ZERNIO_API_KEY in a comment is fine\n',
			'api/ops/b.ts': "const k = credential('zernio');\n",
			'api/ops/c.ts': "const v = readEnv('ANYTHING');\n",
			'api/local.ts': "process.env.ZERNIO_API_KEY ??= '';\n",
			'api/ops/d.test.ts': "process.env.ZERNIO_API_KEY = 'x';\n",
			// A CI script reads the secrets it owns, and only those.
			'scripts/zernio-webhook.ts': 'const key = process.env.ZERNIO_API_KEY;\n',
			'scripts/other.ts': 'const key = process.env.ZERNIO_API_KEY;\n',
			'scripts/dns.sh': '# ZERNIO_API_KEY in a shell comment is fine\n'
		};
		try {
			for (const [path, text] of Object.entries(files)) {
				mkdirSync(dirname(join(dir, path)), { recursive: true });
				writeFileSync(join(dir, path), text);
			}
			mkdirSync(join(dir, 'gates/arch'), { recursive: true });
			// The measure and the lib it lists files with (I-330), beside the tree's own registry.
			for (const f of ['secrets-outside-gateway.ts', 'lib.ts'])
				writeFileSync(
					join(dir, 'gates/arch', f),
					readFileSync(join(ROOT, 'gates/arch', f), 'utf8')
				);
			const r = Bun.spawnSync(['bun', 'gates/arch/secrets-outside-gateway.ts'], { cwd: dir });
			const log = r.stderr.toString();
			expect(scannerCount(r)).toBe(4);
			expect(log).toContain('api/ops/a.ts:1 names the secret ZERNIO_API_KEY');
			expect(log).toContain(
				"api/ops/b.ts:1 asks for the secret 'zernio' but is not its owner (api/zernio.ts, scripts/zernio-webhook.ts)"
			);
			expect(log).toContain('api/ops/c.ts:1 reads the environment directly');
			expect(log).toContain(
				'scripts/other.ts:1 names the secret ZERNIO_API_KEY but is not one of its owners'
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	test('this repository has none', () => expect(measure().count).toBe(0));
});
