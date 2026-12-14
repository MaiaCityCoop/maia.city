import { expect, test } from 'bun:test';
import { bind, digest, plan, verdicts } from '../api/gates/snapshot';
import { useLocal } from './helpers/local';
const { ci } = useLocal('immutable-verdicts');
test('the reviewed baseline binds the verdict and rejects stale or nonfinite measurements', () => {
	const hash = '1'.repeat(64);
	const check = bind(
		{ source: hash, runner: 'metric', rule: '<= 10', baseline: 4, tolerance: 0 },
		'measure.ts'
	);
	const policy = plan([check], [check]);
	const read = (value: number, key = check.key) =>
		verdicts(policy, [{ key, value }], '1', hash, hash).results[check.key];
	expect(read(4)).toBe(true);
	expect(read(5)).toBe(false);
	expect(() => read(NaN)).toThrow();
	expect(() => read(1, bind({ ...check.check, baseline: 5 }, check.path).key)).toThrow();
	expect(() => read(1, bind({ ...check.check, source: '2'.repeat(64) }, check.path).key)).toThrow();
});
test('no legacy verdict write endpoint survives', async () => {
	const { catalog } = await import('../api/ops');
	for (const name of ['gate.report', 'gate.plan', 'gate.apply', 'gate.source', 'ci.passed']) {
		await expect(ci(name, {})).rejects.toThrow('unknown_op');
		expect(catalog().map((o) => o.name)).not.toContain(name);
	}
	const { app } = await import('../api/index');
	const res = await app.fetch(
		new Request('http://localhost/ci/gate.plan', {
			method: 'POST',
			headers: { authorization: 'Bearer forged' }
		})
	);
	expect(res.status).toBe(401);
});
test('G-4: no service writes legacy verdicts or baselines', async () => {
	const out = Bun.spawnSync(['bun', 'gates/verdict-writers.ts']);
	expect(out.exitCode).toBe(0);
	expect(out.stdout.toString().trim()).toBe('0');
});

test('what is hashed is what is stored: every value hashes as it reads back from JSON', () => {
	const values = [
		{ a: undefined, b: 1 },
		{ deep: [{ filter: undefined, rule: '== 1' }, undefined, null] },
		{ at: new Date(0), n: Number.NaN, zero: -0, small: 1e-7 },
		{ b: 1, a: { d: 2, c: [3] } }
	];
	for (const value of values)
		expect(digest('any', value)).toBe(digest('any', JSON.parse(JSON.stringify(value))));
	expect(digest('any', { a: undefined })).toBe(digest('any', {}));
	expect(digest('any', { a: null })).not.toBe(digest('any', {}));
});
