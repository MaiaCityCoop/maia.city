// fal behind our own MCP: any of its models, priced before it runs, never past the limit, and what
// comes out kept as ours. The network here is made up: no test reaches fal or costs anything.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { useLocal } from './helpers/local';

const { run, actors, sql } = useLocal('fal');
const MODEL = 'google/some-tts';
const KEY = 'made-up-for-this-test';
const queue = `https://queue.fal.run/${MODEL}/requests/r1`;
const ask = (more: object = {}) =>
	run('fal.make', { model: MODEL, input: { text: 'Hello' }, max_usd: 1, ...more });

let price: object;
let submit: () => Response;
let state: string;
let output: Response;
let calls: { url: string; auth: string | null; body: unknown }[];

const complete = (usd: string, confidence = 'exact') => ({
	...{ status: 'complete', confidence, cost_total: usd },
	items: [{ cost_total: usd, error: null }]
});

beforeEach(async () => {
	process.env.FAL_KEY = KEY;
	price = complete('0.25');
	let n = 0;
	submit = () =>
		Response.json({ request_id: `r${++n}`, status_url: `${queue}/status`, response_url: queue });
	state = 'COMPLETED';
	output = Response.json({ audio: { url: 'https://v3b.fal.media/files/a/hello.mp3' } });
	calls = [];
	await sql('DELETE FROM recipe');
	await sql('DELETE FROM fal_run');
	useNetwork(async (url, init) => {
		const auth = new Headers(init.headers).get('authorization');
		calls.push({ url: url.href, auth, body: init.body ? JSON.parse(String(init.body)) : null });
		if (url.pathname.endsWith('/estimate')) return Response.json(price);
		if (url.hostname === 'v3b.fal.media')
			return new Response('hello', { headers: { 'content-type': 'audio/mpeg' } });
		if (url.hostname === 'api.fal.ai')
			return Response.json({ models: [{ endpoint_id: MODEL, metadata: { category: 'tts' } }] });
		if (init.method === 'POST') return submit();
		if (url.pathname.endsWith('/status')) return Response.json({ status: state });
		return output;
	});
});
afterAll(() => {
	useNetwork(null);
	delete process.env.FAL_KEY;
});
const submitted = () => calls.filter((c) => c.url === `https://queue.fal.run/${MODEL}`);

test('a price is asked before anything runs, and asking runs nothing', async () => {
	const quote = await run('fal.quote', { model: MODEL, input: { text: 'Hello' } });
	expect(quote).toEqual({ usd: 0.25, confidence: 'exact', spent: 0, limit: 10, days: 30 });
	expect(submitted()).toHaveLength(0);
});

test('it runs for at most what was agreed, and what comes out is ours', async () => {
	await expect(ask({ max_usd: 0.2 })).rejects.toThrow('costs $0.25');
	expect(submitted()).toHaveLength(0);
	const { id, usd } = await ask();
	expect(usd).toBe(0.25);
	expect(submitted()).toEqual([
		{ url: `https://queue.fal.run/${MODEL}`, auth: `Key ${KEY}`, body: { text: 'Hello' } }
	]);
	const done = await run('fal.result', { id });
	expect(done.state).toBe('done');
	expect(done.files).toEqual([
		{
			path: 'audio.url',
			hash: expect.stringMatching(/^[0-9a-f]{64}$/),
			type: 'audio/mpeg',
			size: 5
		}
	]);
	expect((await run('blob.url', { hash: done.files[0].hash })).url).toBeString();
	// The public link needs no key, so it gets none.
	expect(calls.find((c) => c.url.includes('fal.media'))?.auth).toBeNull();
	const before = calls.length;
	expect(await run('fal.result', { id })).toEqual(done);
	expect(calls).toHaveLength(before);
});

test('the limit holds for all runs together, also for two at once', async () => {
	price = complete('6');
	const both = await Promise.allSettled([ask({ max_usd: 6 }), ask({ max_usd: 6 })]);
	expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
	await expect(ask({ max_usd: 6 })).rejects.toThrow('limit of $10');
	expect(submitted()).toHaveLength(1);
	await sql(`UPDATE fal_run SET created_at = now() - interval '31 days'`);
	await ask({ max_usd: 6 });
});

test('what fal cannot price runs only if that is said, and counts with all it may cost', async () => {
	price = { status: 'partial', cost_total: '0.01', items: [{ cost_total: '0.01', error: null }] };
	await expect(ask()).rejects.toThrow('cannot say what this costs');
	expect((await ask({ unpriced: true })).usd).toBe(1);
	const quote = await run('fal.quote', { model: MODEL, input: {} });
	expect(quote).toMatchObject({ usd: null, spent: 1 });
});

test('a refused run costs nothing; one that nobody knows of still counts', async () => {
	submit = () => Response.json({ detail: 'text is too long' }, { status: 422 });
	await expect(ask()).rejects.toThrow('text is too long');
	expect((await run('fal.quote', { model: MODEL, input: {} })).spent).toBe(0);
	submit = () => new Response('busy', { status: 503 });
	await expect(ask()).rejects.toThrow('503');
	expect((await run('fal.quote', { model: MODEL, input: {} })).spent).toBe(0.25);
	expect(submitted()).toHaveLength(2);
});

test('a run says how it goes: waiting, or failed and why', async () => {
	state = 'IN_PROGRESS';
	const { id } = await ask();
	expect(await run('fal.result', { id })).toMatchObject({ state: 'running', files: [] });
	state = 'COMPLETED';
	output = Response.json({ detail: 'no such voice' }, { status: 422 });
	const failed = await run('fal.result', { id });
	expect(failed).toMatchObject({ state: 'failed', files: [] });
	expect(JSON.stringify(failed.output)).toContain('no such voice');
	expect((await run('fal.runs', {}))[0]).toMatchObject({ id, model: MODEL, state: 'failed' });
});

test('something of ours goes in by its hash, as a link that ends', async () => {
	const { id } = await ask();
	const [{ hash }] = (await run('fal.result', { id })).files;
	await ask({ input: { video_url: `blob:${hash}` } });
	const sent = submitted()[1].body as { video_url: string };
	expect(sent.video_url).toStartWith('http');
	await expect(ask({ input: { video_url: `blob:${'0'.repeat(64)}` } })).rejects.toThrow('no blob');
});

test('models are found by what they do, and only an admin with a key set gets anywhere', async () => {
	expect((await run('fal.models', { query: 'voice' }))[0].model).toBe(MODEL);
	await expect(run('fal.models', { query: 'voice' }, actors.traveler)).rejects.toThrow('forbidden');
	await expect(ask({ model: '../x' })).rejects.toThrow();
	delete process.env.FAL_KEY;
	await expect(ask()).rejects.toThrow('no key');
});
