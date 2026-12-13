import { expect, test } from 'bun:test';
import { CAPACITY, potential } from '../api/capacity';
import { BUDGET } from '../api/outbox/github';

test('GitHub transport is bounded by both write budgets', () => {
	expect(potential().github_writes_per_hour).toEqual({ value: 400, bound: 'writes.perHour' });
	const c = structuredClone(CAPACITY);
	c.github.writes.perMinute = 5;
	expect(potential(c).github_writes_per_hour.value).toBe(300);
});
test('the code that enforces the limits reads them from api/capacity.ts, not a copy', async () => {
	process.env.API_URL ??= 'http://localhost:0';
	const { config } = await import('../api/config');
	expect(config.github.actionsAtOnce).toBe(CAPACITY.github.actionsAtOnce);
	expect(BUDGET).toBe(CAPACITY.github.writes);
});

test('the write budget scanner reports the enforced hourly limit', () => {
	const r = Bun.spawnSync(['bun', 'gates/arch/potential-writes.ts']);
	expect(r.exitCode).toBe(0);
	expect(r.stdout.toString().trim()).toBe('400');
});
