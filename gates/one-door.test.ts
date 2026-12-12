// G (I-335) One door: webhooks and jobs are ops run through runOp by declared system principals.
// Authorization, input parsing and the observed log line happen at one door, or some entry skips
// them. So: an op context is built only in api/ops/index.ts; a system principal is built only there,
// and every one it builds is declared in api/access/groups.json (systems), in its own groups; each
// webhook route is one webhook() factory (verify, then runOp), never verifyInbound or once by hand;
// each job is one row of the JOBS table, which neon.ts's triggers are built from, run as an op.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(f, 'utf8');
const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory()
			? files(p)
			: p.endsWith('.ts') && !p.endsWith('.test.ts')
				? [p]
				: [];
	});
const API = files('api');

useLocal('one-door');
beforeAll(async () => {
	(await import('../api/forge')).setForge({
		check: async () => {},
		pulls: async () => ({}),
		dispatch: async () => {}
	} as never);
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

test('an op context is built only in api/ops/index.ts', () => {
	expect(API.filter((f) => f !== 'api/ops/index.ts' && /\bcontextFor\(/.test(read(f)))).toEqual([]);
});

test('a system principal is built only at the door, and each is declared in groups.json', async () => {
	const builders = API.filter(
		(f) =>
			!['api/principal.ts', 'api/ops/index.ts'].includes(f) && /systemPrincipal\(/.test(read(f))
	);
	expect(builders).toEqual([]);
	const groups = (await import('../api/access/groups.json')).default as {
		systems?: Record<string, string[]>;
		groups: Record<string, unknown>;
	};
	const { SYSTEMS } = await import('../api/ops');
	const declared = groups.systems ?? {};
	for (const id of Object.keys(SYSTEMS)) {
		expect(declared[id], `system ${id} is declared`).toBeDefined();
		for (const g of declared[id]!) expect(groups.groups[g], `group ${g}`).toBeDefined();
	}
});

test('each system holds only its own door: a webhook may not run a job, nor a person a webhook', async () => {
	const { SYSTEMS } = await import('../api/ops');
	const { may } = await import('../api/access');
	const { JOBS } = await import('../api/jobs');
	for (const job of Object.values(JOBS)) {
		expect(may(SYSTEMS.schedule, job.op), job.op).toBe(true);
		expect(may(SYSTEMS.github, job.op), job.op).toBe(false);
	}
	for (const [id, op] of [
		['github', 'webhook.github'],
		['zernio', 'webhook.zernio'],
		['polar', 'webhook.polar'],
		['postmark', 'webhook.postmark'],
		['postmark', 'webhook.postmark_inbound']
	] as const) {
		expect(may(SYSTEMS[id], op), op).toBe(true);
		expect(may(SYSTEMS.schedule, op), op).toBe(false);
		const admin = { id: 'a', name: 'A', role: 'admin', liveRole: 'admin', agent: false } as const;
		expect(may(admin as never, op), op).toBe(false);
	}
});

test('every webhook route is the one webhook() factory: verified, then run through runOp', () => {
	for (const f of ['github', 'polar', 'postmark', 'zernio'].map((r) => `api/routes/${r}.ts`)) {
		const t = read(f);
		expect(t, f).toMatch(/\bwebhook\(\{/);
		expect(t, f).not.toMatch(/\b(verifyInbound|once)\(/);
	}
});

test('neon.ts schedules exactly the JOBS table, and each job is an op', async () => {
	const { JOBS } = await import('../api/jobs');
	const neon = (await import('../neon')).default as {
		triggers: Record<string, { functionPath: string; cron: string }>;
	};
	const scheduled: Record<string, string> = Object.fromEntries(
		Object.values(neon.triggers).map((t) => [t.functionPath, t.cron])
	);
	const table: Record<string, string> = Object.fromEntries(
		Object.entries(JOBS).flatMap(([path, j]) => (j.cron ? [[path, j.cron]] : []))
	);
	expect(scheduled).toEqual(table);
	expect(read('neon.ts')).toMatch(/from '\.\/api\/jobs'/);
	const { allOps } = await import('../api/ops');
	const names = new Set(allOps().map((o) => o.name));
	for (const job of Object.values(JOBS)) expect(names.has(job.op), job.op).toBe(true);
	expect(read('api/routes/jobs.ts')).not.toMatch(/from '\.\.\/ops\/(actors|watch|thumbnails)'/);
});

test('each system runs its own ops through the door and answers', async () => {
	const { runSystem } = await import('../api/ops');
	for (const op of ['job.actors', 'job.pr_facts', 'job.watch'])
		expect(typeof (await runSystem('schedule', op)), op).toBe('object');
	expect(await runSystem('release', 'release.status', { sha: null })).toBeDefined();
	expect(
		await runSystem('accounts', 'mail.code', { email: 'a@example.com', otp: '123456' })
	).toEqual({ mail: expect.any(String) });
	// A system may not run another's door: the schedule sends no code mail.
	await expect(
		runSystem('schedule', 'mail.code', { email: 'a@example.com', otp: '1' })
	).rejects.toMatchObject({ status: 403 });
});
