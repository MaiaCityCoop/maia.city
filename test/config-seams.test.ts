// I-179: the config and client seam measures of I-175's second slice see what they claim to see. Each
// runs on a throwaway tree with one violation per shape next to the allowed forms, then on this
// repository.
import { describe, expect, test } from 'bun:test';
import { measure, on } from './helpers/measure';

describe('rule 21: the environment is read only in api/config.ts', () => {
	test('reads outside config are found; config, src/env.ts and the local entry points are not', () => {
		const r = on(
			{
				'api/config.ts': 'export const config = { get key() { return process.env.KEY; } };\n',
				'api/dev.ts': 'const port = Number(process.env.PORT ?? 8787);\n',
				'src/env.ts': 'export const name = import.meta.env.PUBLIC_ENV_NAME;\n',
				'api/ops/x.ts':
					'// process.env.X in a comment does not count\nconst k = process.env.KEY;\n',
				'src/lib/y.ts': 'export const e = import.meta.env.MODE;\n',
				'scripts/z.ts': 'const t = process.env.GITHUB_TOKEN;\n'
			},
			'env-outside-config'
		);
		expect(r.count).toBe(2);
		expect(r.log).toContain('api/ops/x.ts:2 reads the environment');
		expect(r.log).toContain('src/lib/y.ts:1 reads the environment');
		expect(r.log).toContain('api/config.ts and read config');
	});
	test('this repository has none', () => expect(measure('env-outside-config').count).toBe(0));
});

describe('rule 6: service clients are made only inside their seams', () => {
	test('a service SDK imported outside its seam is found; seams and type imports are not', () => {
		const r = on(
			{
				'api/ai.ts': "import { OpenAI } from 'openai';\n",
				'api/adapters/neon.ts':
					"import pg from 'pg';\nimport { S3Client } from '@aws-sdk/client-s3';\n",
				'api/ops/x.ts': [
					"import type { Polar } from '@polar-sh/sdk/2026-10';",
					"import { ServerClient } from 'postmark';",
					"const { OpenAI } = await import('openai');",
					"import pg from 'pg';"
				].join('\n')
			},
			'sdk-outside-seams'
		);
		expect(r.count).toBe(3);
		expect(r.log).toContain('api/ops/x.ts:2 imports postmark outside its seam');
		expect(r.log).toContain('api/ops/x.ts:3 imports openai outside its seam');
		expect(r.log).toContain('api/ops/x.ts:4 imports pg outside its seam');
	});
	test('this repository has none', () => expect(measure('sdk-outside-seams').count).toBe(0));
});

test('late local setup enables delivery only on localhost and never permits a deployed test setting', () => {
	const probe = `
		import assert from 'node:assert/strict';
		import { isPglite } from './api/config';
		import { requireLiveDelivery } from './api/ops/delivery';
		import { assertDeployed } from './api/adapters/boot';
		assert.equal(isPglite(), false);
		if (process.env.NEON_BRANCH === 'live') {
			requireLiveDelivery();
			assert.throws(assertDeployed, /ZERNIO_API_KEY/);
		} else if (process.env.NEON_BRANCH === 'next') {
			assert.throws(requireLiveDelivery, { status: 403, code: 'not_live' });
			if (process.env.MAIA_DB) assert.throws(assertDeployed, /MAIA_DB/);
			else assertDeployed();
		} else {
			assert.throws(requireLiveDelivery, /not_live/);
			const { startTestLocal } = await import('./test/helpers/local');
			const local = await startTestLocal('config-seams');
			try {
				assert.equal(isPglite(), true);
				requireLiveDelivery();
				assert.throws(assertDeployed, /MAIA_DB/);
			} finally { await local.stop(); }
		}`;
	for (const env of [
		{},
		{ NEON_BRANCH: 'next' },
		{ NEON_BRANCH: 'next', MAIA_DB: 'pglite' },
		{ NEON_BRANCH: 'live' }
	]) {
		const r = Bun.spawnSync([process.execPath, '--no-env-file', '-e', probe], {
			env: { API_URL: 'http://localhost:0', ...env }
		});
		expect(r.exitCode, r.stderr.toString()).toBe(0);
	}
}, 15000);
