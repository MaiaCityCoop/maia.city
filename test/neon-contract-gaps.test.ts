// I-199: the Neon half of the adapter contract runs whole. The measure finds a skipped contract test
// and a CONTRACT_TARGET=neon step without the object-storage keys on a throwaway tree, and passes
// the shape the deploy job uses.
import { expect, test } from 'bun:test';
import { on as planted, measure as scan } from './helpers/measure';
const on = (tree: Record<string, string>) => planted(tree, 'neon-contract-gaps');

const step = (run: string) =>
	['jobs:', '  deploy:', '    steps:', '      - name: Adapter contract against Neon', run].join(
		'\n'
	);

test('a skipped contract test and a step without the storage keys are found', () => {
	const r = on({
		'test/contract.test.ts':
			// the skipped contract test the measure must find (I-199)
			"test.skipIf(!process.env.KEY)('files', () => {});\ntest('db', () => {});",
		'.github/workflows/deploy.yml': step(
			'        run: CONTRACT_TARGET=neon bun --env-file=.env.deploy test test/contract.test.ts'
		)
	});
	expect(r.count).toBe(2);
	expect(r.log).toContain('test/contract.test.ts:1');
	expect(r.log).toContain('.github/workflows/deploy.yml:5');
});

test('the keys pulled for the step and loaded by it pass, across a line continuation', () => {
	const r = on({
		'test/contract.test.ts': "test('files', () => {});",
		'.github/workflows/deploy.yml': step(
			[
				'        run: |',
				'          bunx neon@latest env pull --branch next \\',
				'            --services object-storage --file .env.storage',
				'          CONTRACT_TARGET=neon bun --env-file=.env.deploy --env-file=.env.storage test x'
			].join('\n')
		)
	});
	expect(r.count).toBe(0);
});

test('keys pulled but not loaded still count', () => {
	const r = on({
		'test/contract.test.ts': "test('files', () => {});",
		'.github/workflows/deploy.yml': step(
			[
				'        run: |',
				'          neon env pull --services object-storage --file .env.storage',
				'          CONTRACT_TARGET=neon bun --env-file=.env.deploy test x'
			].join('\n')
		)
	});
	expect(r.count).toBe(1);
});

test('this repository runs the whole contract on Neon', () =>
	expect(scan('neon-contract-gaps').count).toBe(0));
