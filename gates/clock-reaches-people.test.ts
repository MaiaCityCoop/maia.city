// I-473: the clock cannot report its own stop. /health says it on every plain read, without failing
// or slowing a release, and every signed-in board page shows it.
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { useLocal } from '../test/helpers/local';
import { bannerText, clockBanner, UNREACHED } from '../src/lib/clock-banner';

const { sql } = useLocal('gate-clock-reaches-people');
const health = async (path = '/health', maxAge = 0) => {
	const { app } = await import('../api/index');
	const res = await app.request(path, {}, { clockMaxAgeMs: maxAge });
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
	// The readiness probe a release waits on never reads the clock.
	const probe = await health('/health?ready=1');
	expect(probe.body).toMatchObject({ ok: true, ready: true });
	expect(probe.body).not.toHaveProperty('stopped');

	// It runs again and the watcher measured: nothing to say.
	await sql(
		`INSERT INTO job_run (path, started_at, ended_at, ok) VALUES ('/jobs/actors', now(), now(), true)`
	);
	await sql(`INSERT INTO watch_signal (name, position, value, threshold, crossed, evidence, measured_at)
	           VALUES ('runs_broken', 0, 0, 0, false, 'none', now())`);
	expect((await health()).body.stopped).toBeNull();
});

test('one reading serves every reader for its age: public reads cannot flood the store', async () => {
	const { getAdapters, setAdapters } = await import('../api/adapters');
	const { clockHealth } = await import('../api/ops/index');
	const adapters = getAdapters();
	let reads = 0;
	setAdapters({
		...adapters,
		db: {
			...adapters.db,
			query: (async (text: string, params?: unknown[]) => {
				reads++;
				return adapters.db.query(text, params);
			}) as typeof adapters.db.query
		}
	});
	try {
		const now = Date.now();
		await clockHealth({ maxAgeMs: 0, now });
		const first = reads;
		expect(first).toBeGreaterThan(0);
		await Promise.all(
			Array.from({ length: 20 }, (_, i) => clockHealth({ maxAgeMs: 30_000, now: now + i }))
		);
		expect(reads).toBe(first);
		await clockHealth({ maxAgeMs: 30_000, now: now + 30_000 });
		expect(reads).toBe(2 * first);
	} finally {
		setAdapters(adapters);
	}
});

test('a store that fails, hangs or is missing reads as unseen, never as running, and leaks nothing', async () => {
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
		expect(await clockHealth({ ms: 50, maxAgeMs: 0 })).toContain('cannot be read');
		expect(Date.now() - started).toBeLessThan(1_000);

		setAdapters({ ...adapters, db: undefined as never });
		expect(await clockHealth({ maxAgeMs: 0 })).toContain('cannot be read');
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

const dir = mkdtempSync(join(import.meta.dir, '../node_modules/.cache-clock-banner-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('every signed-in page draws what /health says, and says so when it cannot read it', async () => {
	expect(clockBanner({ ok: true, stopped: null })).toBeNull();
	expect(clockBanner({ ok: true })).toBeNull();
	expect(clockBanner(null)).toBeNull();
	expect(bannerText({ value: 'stopped', error: 'network' })).toBe(UNREACHED);

	const built = await Bun.build({
		entrypoints: ['src/lib/ClockBanner.svelte'],
		outdir: dir,
		target: 'bun',
		external: ['svelte', 'svelte/*'],
		plugins: [
			{
				name: 'svelte',
				setup(b) {
					// The reading stands in for what query() holds after reading /health.
					b.onResolve({ filter: /\/data\.svelte$/ }, () => ({ path: 'data', namespace: 'stub' }));
					b.onResolve({ filter: /^\.\/api$/ }, () => ({ path: 'api', namespace: 'stub' }));
					b.onLoad({ filter: /^data$/, namespace: 'stub' }, () => ({
						contents: 'export const query = () => globalThis.clockRead;',
						loader: 'js'
					}));
					b.onLoad({ filter: /^api$/, namespace: 'stub' }, () => ({
						contents: "export const API_URL = '';",
						loader: 'js'
					}));
					b.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({
						contents: compile(readFileSync(path, 'utf8'), { generate: 'server', filename: path }).js
							.code,
						loader: 'js'
					}));
				}
			}
		]
	});
	const Banner = (await import(built.outputs[0]!.path)).default;
	const draw = (value: string | null, error: string | null = null) => {
		Object.assign(globalThis, { clockRead: { value, error, loading: false } });
		return render(Banner, { props: {} }).body;
	};
	const stop = 'The clock has not run since 2026-12-14 10:05 UTC.';
	expect(draw(stop)).toMatch(/<p[^>]*role="alert"[^>]*>The clock has not run since 2026-12-14/);
	expect(draw(null)).not.toContain('<p');
	expect(draw(stop, 'network')).toContain(UNREACHED);

	// Every view is drawn in the one Shell; it draws the banner for whoever is signed in.
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/<Shell[^>]*\sclock=\{!!me\}[^>]*>/);
	const shell = readFileSync('src/lib/shell/Shell.svelte', 'utf8');
	// Its own chunk through LazyView, only for someone signed in, before the view; never in the first
	// load. Quiet: the view below already says 'Loading…', the banner must not say it a second time.
	expect(shell).toMatch(
		/\{#if clock\}\s*<LazyView load=\{\(\) => import\('\.\.\/ClockBanner\.svelte'\)\} quiet \/>\s*\{\/if\}\s*\{@render children\(\)\}/
	);
	expect(shell).not.toMatch(/import ClockBanner/);
});

/** LazyView compiled for the server, outside a SvelteKit app (as in gates/view-load.test.ts). */
async function lazyView(source: string) {
	const file = join(dir, `LazyView-${process.pid}-${Math.random().toString(36).slice(2)}.js`);
	const code = source
		.replace(
			/import \{ updated \} from '\$app\/state';/,
			'const updated = { current: false, check: () => Promise.resolve(false) };'
		)
		.replace(
			/from '\.\/release(\.ts)?'/,
			`from '${join(import.meta.dir, '../src/lib/release.ts')}'`
		);
	writeFileSync(file, compile(code, { generate: 'server', filename: 'LazyView.svelte' }).js.code);
	return (await import(file)).default;
}

test('the banner loads quietly, and quiet hides only the wait, never a failure', async () => {
	const source = readFileSync('src/lib/LazyView.svelte', 'utf8');
	const LazyView = await lazyView(source);
	const pending = (quiet: boolean) =>
		render(LazyView, {
			props: { load: () => new Promise(() => {}), children: () => {}, quiet },
			context: new Map()
		}).body;
	expect(pending(false)).toContain('Loading…');
	expect(pending(true)).not.toContain('Loading…');
	expect(pending(true)).not.toMatch(/role="status"/);

	// quiet reaches nothing but the pending text: no alias of it, and the failure (alert and
	// Try again, G-446) is drawn whatever quiet or the caller says: the {:catch} block is exactly this.
	const code = source
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/\/\/.*$/gm, '')
		.replace(/<!--[\s\S]*?-->/g, '');
	expect(code.match(/\bquiet\b/g)).toHaveLength(3);
	expect(code).toMatch(/\bquiet = false,/);
	expect(code).toMatch(/\bquiet\?: boolean;/);
	expect(code).toMatch(
		/\{#await view\}\s*\{#if !quiet\}\s*<p class="empty" role="status">Loading…<\/p>\s*\{\/if\}\s*\{:then loaded\}/
	);
	const failed = code.slice(code.indexOf('{:catch'), code.indexOf('{/await}')).replace(/\s+/g, ' ');
	expect(failed.trim()).toBe(
		[
			'{:catch} <div class="error" role="alert"> {#if updated.current && busy()}',
			'<p>A new version is out. Close the chat, then try again to load it.</p> {:else}',
			'<p>This view could not load. You may be offline, or a new version is out.</p> {/if}',
			'<button type="button" onclick={retry}>Try again</button> </div>'
		].join(' ')
	);
});
