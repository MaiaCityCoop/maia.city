// CI validates neon.ts before merge; a config the Neon CLI would refuse fails the check.
import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkNeonConfig } from '../scripts/check-neon-config';

// Inside the repository, so the copy resolves @neon/config like neon.ts does.
const dir = mkdtempSync(join(import.meta.dir, '..', 'node_modules', '.neon-check-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const real = readFileSync(join(import.meta.dir, '..', 'neon.ts'), 'utf8');
const variant = (name: string, source: string) => {
	mkdirSync(join(dir, name));
	const path = join(dir, name, 'neon.ts');
	// neon.ts imports the JOBS table; the copy imports the repository's.
	writeFileSync(
		path,
		source.replace("from './api/jobs'", `from '${join(import.meta.dir, '..', 'api', 'jobs')}'`)
	);
	return path;
};

test('the repository neon.ts passes the check without any secrets set', async () => {
	await expect(checkNeonConfig(join(import.meta.dir, '..', 'neon.ts'))).resolves.toEqual([]);
});

test('an env var without required fails, as on the next deploy of #78', async () => {
	const broken = real.replace(
		/MAIA_COMMIT: \{ value: process\.env\.MAIA_COMMIT, required: true \}/,
		'MAIA_COMMIT: { value: process.env.MAIA_COMMIT }'
	);
	expect(broken).not.toBe(real);
	const problems = await checkNeonConfig(variant('missing-required', broken));
	expect(problems.join('\n')).toContain('required is missing');
});

test('an invalid function slug fails', async () => {
	const broken = real.replace(/\n\t\tapi: \{/, '\n\t\t"my-api": {');
	expect(broken).not.toBe(real);
	expect(await checkNeonConfig(variant('bad-slug', broken))).not.toEqual([]);
});
