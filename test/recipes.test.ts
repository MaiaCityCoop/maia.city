// How every sound, picture and video was made stays with it: model, words, settings and what went
// in, from fal's own history or said by whoever cut it. The network here is made up.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { useLocal } from './helpers/local';

const { run, actors, sql } = useLocal('recipes');
const MODEL = 'fal-ai/some-tts';
const file = (name: string) => `https://v3b.fal.media/files/b/${name}`;
const words = { prompt: 'Go now.', style_instructions: 'Calm, warm.', voice: 'Rasalgethi' };
const past = (request: string, more: object = {}) => ({
	...{ request_id: request, endpoint_id: MODEL, sent_at: '2026-12-29T18:10:09.177Z' },
	...{ ended_at: '2026-12-29T18:10:11.916Z', status_code: 200, json_input: words },
	json_output: { audio: { url: file(`${request}.wav`) } },
	...more
});
const recall = (more: object = {}) => run('fal.ingest', { models: [MODEL], ...more });

let items: object[];
let gone: string[];
let asked: URL[];
beforeEach(async () => {
	process.env.FAL_KEY = 'made-up-for-this-test';
	[items, gone, asked] = [[past('r1')], [], []];
	await sql('DELETE FROM recipe');
	await sql('DELETE FROM fal_run');
	useNetwork(async (url) => {
		asked.push(url);
		if (url.pathname.endsWith('/by-endpoint'))
			return Response.json({ items, next_cursor: 'c2', has_more: true });
		if (url.pathname.endsWith('/estimate'))
			return Response.json({ status: 'complete', confidence: 'exact', cost_total: '0.02' });
		if (gone.includes(url.href)) return new Response('', { status: 404 });
		const type = url.href.endsWith('.png') ? 'image/png' : 'audio/wav';
		return new Response(url.pathname, { headers: { 'content-type': type } });
	});
});
afterAll(() => {
	useNetwork(null);
	delete process.env.FAL_KEY;
});

test('what fal remembers is written down once, with every word and file, and counts nothing', async () => {
	const face = file('face.png');
	items = [past('r1', { json_input: { ...words, image_urls: [face] } })];
	const first = await recall({ since: '2026-12-01T00:00:00Z' });
	expect(first).toMatchObject({ next: 'c2', known: 0 });
	expect(asked[0].searchParams.get('expand')).toBe('payloads');
	expect(asked[0].searchParams.get('start')).toBe('2026-12-01T00:00:00Z');
	const [one] = await run('fal.runs', {});
	expect(one).toMatchObject({ model: MODEL, usd: 0.02, state: 'done', request: 'r1' });
	expect(one.input.style_instructions).toBe('Calm, warm.');
	expect(one.at).toStartWith('2026-12-29 18:10:09');
	expect(one.files[0].hash).toMatch(/^[0-9a-f]{64}$/);
	expect(one.given).toMatchObject([{ path: 'image_urls.0', url: face, type: 'image/png' }]);
	expect((await run('fal.quote', { model: MODEL, input: {} })).spent).toBe(0);
	expect(await recall()).toMatchObject({ runs: [], known: 1 });
	const [{ recipes }] = [await run('engine.recipes', { hash: one.files[0].hash })];
	expect(recipes[0]).toMatchObject({ hash: one.files[0].hash, model: MODEL, request: 'r1' });
	expect(recipes[0].input.prompt).toBe('Go now.');
});

test('a run of fal.make is not written down twice, and one still going or lost is told apart', async () => {
	await sql(`INSERT INTO fal_run (model, input, usd, state, created_by, request)
		VALUES ('x/y', '{}', 1, 'done', 'u-admin', 'r1')`);
	gone = [file('r3.wav')];
	items = [past('r1'), past('r2', { ended_at: null, status_code: null }), past('r3')];
	items.push(past('r4', { status_code: 422, json_output: { detail: 'no such voice' } }));
	const got = await recall();
	expect(got.known).toBe(1);
	expect(got.runs.map((r: { request: string; state: string }) => [r.request, r.state])).toEqual([
		['r3', 'done'],
		['r4', 'failed']
	]);
	const lost = (await run('fal.runs', {})).find((r: { request: string }) => r.request === 'r3');
	expect(lost.files).toEqual([{ path: 'audio.url', url: file('r3.wav'), type: 'gone' }]);
	await expect(recall({ models: [MODEL] }).then(() => 1)).resolves.toBe(1);
	await expect(run('fal.ingest', { models: [MODEL] }, actors.traveler)).rejects.toThrow(
		'forbidden'
	);
});

test('nothing comes in without its recipe: a known run, or in words how it was made', async () => {
	const url = file('r1.wav');
	await expect(run('engine.sound', { url })).rejects.toThrow('how it was made');
	await recall();
	const { sound } = await run('engine.sound', { url });
	const mix = await run('engine.sound', {
		...{ url: file('mix.wav'), how: 'First 2 s, 3 dB louder', from: [sound] }
	});
	const { recipes } = await run('engine.recipes', { hash: mix.sound });
	expect(recipes).toMatchObject([
		{ hash: mix.sound, how: 'First 2 s, 3 dB louder', from: [sound], model: null },
		{ hash: sound, model: MODEL, input: words }
	]);
	const odd = { url: file('odd.wav'), how: 'Cut', from: ['0'.repeat(64)] };
	await expect(run('engine.sound', odd)).rejects.toThrow('no blob');
});

test('a film says how all of it was made and what is missing, and takes nothing new without', async () => {
	const { hash } = await run('blob.put', { base64: btoa('beep'), contentType: 'audio/wav' });
	const shot = {
		...{ id: 'a', title: 'a', seconds: 5, from: 0 },
		keys: [{ id: 'a', t: 0, eye: [0, 2, 4], look: [0, 0, 0], fov: 35 }]
	};
	const hum = { id: 'hum', lane: 'music', sound: hash, at: 1, seconds: 4, title: 'Hum' };
	const data = { world: { doc: 'w', at: 'main' }, shots: [shot], sounds: [] };
	await run('engine.create', { id: 'told', kind: 'timeline', title: 'Told', data });
	const add = () =>
		run('engine.edit', { id: 'told', message: 'Hum', set: [{ path: 'sounds', value: [hum] }] });
	await expect(add()).rejects.toThrow(hash);
	await run('engine.recipe_add', { items: [{ hash, how: 'Hummed into a phone' }] });
	await add();
	expect(await run('engine.recipes', { id: 'told' })).toMatchObject({
		...{ recipes: [{ hash, how: 'Hummed into a phone', used: ['sounds.hum.sound'] }], missing: [] }
	});
	await sql('DELETE FROM recipe');
	expect((await run('engine.recipes', { id: 'told' })).missing).toEqual([
		{ hash, used: ['sounds.hum.sound'] }
	]);
	// What was in it before stays: only something new needs its recipe.
	await run('engine.edit', {
		id: 'told',
		message: 'Later',
		set: [{ path: 'sounds.hum.at', value: 2 }]
	});
});
