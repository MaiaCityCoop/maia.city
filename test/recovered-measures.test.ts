// Exercise each restored metric on a clean tree and a planted regression.
import { expect, test } from 'bun:test';
import { on } from './helpers/measure';

test('views cannot acquire an editor outside the approved inputs', () => {
	const fields = '<input><textarea></textarea><select></select><p contenteditable></p>';
	const clean = { 'src/lib/league/Ask.svelte': fields, 'src/lib/Card.svelte': '<article/>' };
	expect(on(clean, '../no-inputs').count).toBe(0);
	expect(on({ ...clean, 'src/lib/Card.svelte': fields }, '../no-inputs').count).toBe(4);
});
test('Node functions cannot depend on the Bun development runtime', () => {
	const dev = "import {x} from 'bun:test'; Bun.file('sample');";
	const clean = { 'api/local.ts': dev, 'api/dev.ts': dev, 'api/ops/ok.ts': 'export const x=1' };
	expect(on(clean, 'bun-only-api').count).toBe(0);
	expect(on({ ...clean, 'api/ops/wrong.ts': dev }, 'bun-only-api').count).toBe(2);
});
test('emoji are found in UI, docs and hidden workflows', () => {
	const symbol = String.fromCodePoint(0x1f320);
	const clean = {
		'README.md': 'Plain',
		'src/lib/Header.svelte': 'Star',
		'.github/workflows/test.yml': 'name: Test'
	};
	expect(on(clean, 'emojis').count).toBe(0);
	expect(on(Object.fromEntries(Object.keys(clean).map((k) => [k, symbol])), 'emojis').count).toBe(
		3
	);
});
test('other package managers in package scripts, workflows and lockfiles', () => {
	const pkg = (build: string) => JSON.stringify({ scripts: { build } });
	const clean = {
		'package.json': pkg('bun run test'),
		'.github/workflows/test.yml': '  - run: bun test'
	};
	expect(on(clean, 'bun-not-npm').count).toBe(0);
	expect(
		on(
			{
				'package.json': pkg('npm run test && npx tsc'),
				'.github/workflows/test.yml': '  - run: yarn test\n      pnpm run build',
				'yarn.lock': ''
			},
			'bun-not-npm'
		).count
	).toBe(5);
});
test('environment decisions stay in configuration and adapter code', () => {
	const env = 'config.env; ctx.isAccountSystem; process.env.FLAG';
	const clean = { 'api/config.ts': env, 'api/adapters/local.ts': env, 'src/lib/live/a.ts': env };
	expect(on(clean, 'env-seam').count).toBe(0);
	expect(on({ ...clean, 'src/Bad.svelte': env }, 'env-seam').count).toBe(3);
});
test('only ops, migrations and adapters may query the database', () => {
	const read = 'db.query<Row>(); pool.connect();';
	const clean = {
		'api/ops/read.ts': read,
		'api/adapters/read.ts': read,
		'api/migrations.ts': read
	};
	expect(on(clean, 'db-outside-ops').count).toBe(0);
	expect(
		on({ ...clean, 'api/judge.ts': read, 'src/view.svelte': 'db.query()' }, 'db-outside-ops').count
	).toBe(3);
});
test('retry waits stay in the shared helpers', () => {
	const wait = 'Bun.sleep(1); sleep(2); new Promise(r=>setTimeout(r,3));';
	const clean = { 'scripts/retry.ts': wait, 'api/retry.ts': wait };
	expect(on(clean, 'sleeps').count).toBe(0);
	expect(on({ ...clean, 'scripts/check.ts': wait }, 'sleeps').count).toBe(3);
});
test('nesting resets per function, ignores else-if chains and counts level four once', () => {
	const safe = 'if(a) if(b) if(c) { function f(){if(d) x();} } else if(e) y();';
	const clean = { 'api/flow.ts': safe };
	expect(on(clean, 'nesting').count).toBe(0);
	expect(
		on({ ...clean, 'src/flow.ts': 'if(a) for(;;) if(b) while(c) if(d) x();' }, 'nesting').count
	).toBe(1);
});
