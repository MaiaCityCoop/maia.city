// I-473: the clock cannot report its own stop. /health says it on every read, without failing a
// release, and every signed-in board page shows it.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';
import { clockBanner } from '../src/lib/clock-banner';

const { sql } = useLocal('gate-clock-reaches-people');
const health = async () => {
	const { app } = await import('../api/index');
	const res = await app.request('/health');
	return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

test('/health says nothing where no clock ever ran, and since when once it stopped', async () => {
	const quiet = await health();
	expect(quiet.status).toBe(200);
	expect(quiet.body.stopped).toBeNull();

	await sql(
		`INSERT INTO job_run (path, started_at, ended_at, ok)
		 VALUES ('/jobs/actors', now() - interval '2 hours', now() - interval '2 hours', true)`
	);
	const halted = await health();
	// A stopped clock is said, never a reason for 503: a release must not wait for it.
	expect(halted.status).toBe(200);
	expect(halted.body.ok).toBe(true);
	expect(halted.body.stopped).toStartWith('The clock has not run since ');

	// It runs again and the watcher measured: nothing to say.
	await sql(
		`INSERT INTO job_run (path, started_at, ended_at, ok) VALUES ('/jobs/actors', now(), now(), true)`
	);
	await sql(`INSERT INTO watch_signal (name, position, value, threshold, crossed, evidence, measured_at)
	           VALUES ('runs_broken', 0, 0, 0, false, 'none', now())`);
	expect((await health()).body.stopped).toBeNull();
});

test('a store that fails or hangs reads as unseen, never as running, and leaks no error', async () => {
	const { getAdapters, setAdapters } = await import('../api/adapters');
	const { clockHealth } = await import('../api/ops/index');
	const adapters = getAdapters();
	const fail = async () => {
		throw Error('private database details');
	};
	try {
		setAdapters({ ...adapters, db: { ...adapters.db, query: fail } });
		const down = await health();
		expect(down.status).toBe(200);
		expect(down.body.stopped).toContain('cannot be read');
		expect(JSON.stringify(down.body)).not.toContain('private database details');

		setAdapters({ ...adapters, db: { ...adapters.db, query: () => new Promise(() => {}) } });
		const started = Date.now();
		expect(await clockHealth(50)).toContain('cannot be read');
		expect(Date.now() - started).toBeLessThan(1_000);
	} finally {
		setAdapters(adapters);
	}
	// The clock's log reads, the watcher's readings do not: unseen, not "never measured".
	await sql('ALTER TABLE watch_signal RENAME TO watch_signal_away');
	try {
		expect((await health()).body.stopped).toBe(
			"The watcher's readings cannot be read, so a stopped clock is not seen."
		);
	} finally {
		await sql('ALTER TABLE watch_signal_away RENAME TO watch_signal');
	}
});

test('every signed-in page shows what /health says, and nothing while the clock runs', () => {
	expect(clockBanner({ ok: true, stopped: null })).toBeNull();
	expect(clockBanner({ ok: true })).toBeNull();
	expect(clockBanner(null)).toBeNull();
	expect(clockBanner({ stopped: 'The clock has not run since 2026-12-14 10:05 UTC.' })).toBe(
		'The clock has not run since 2026-12-14 10:05 UTC.'
	);
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/<Shell[^>]*>\s*\{#if me\}\s*<ClockBanner \/>\s*\{\/if\}/);
	const banner = readFileSync('src/lib/ClockBanner.svelte', 'utf8');
	expect(banner).toContain('/health');
	expect(banner).toContain('clockBanner(');
	expect(banner).toContain('role="alert"');
});
