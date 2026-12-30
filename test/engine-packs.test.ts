// A finished film goes from one environment to another: its last version only, with all it needs.
import { expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { NEXT_FILES_HOST } from '../api/urls';
import { blobHash, storeBlob } from '../api/ops/blob-store';
import { useLocal } from './helpers/local';

const next = useLocal('packs-next');
const live = useLocal('packs-live');
const bytes = new TextEncoder().encode('beep');
const HASH = blobHash(bytes);
const how = 'Hummed for this test';
const shot = {
	...{ id: 'a', title: 'a', seconds: 5, from: 0 },
	keys: [{ id: 'a', t: 0, eye: [0, 2, 4], look: [0, 0, 0], fov: 35 }]
};
const hum = { id: 'hum', lane: 'music', sound: HASH, at: 1, seconds: 4, title: 'Hum' };
const wgsl = (red: string) => ({
	'surface.wgsl': `fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {\n\treturn SurfaceOut(vec3f(${red}, 0.0, 0.0), 0.5, 0.0, 0.0, p.normal);\n}\n`
});
const reads = async (env: typeof next, id: string, at = 'main') =>
	env.run('engine.read', { id, at });

/** What next keeps, on the network under its public name. */
function open() {
	next.ctx.files.downloadUrl = async (key) => `https://${NEXT_FILES_HOST}/${key}?signed`;
	useNetwork(async (url) => {
		const kept = await next.ctx.files.get(url.pathname.slice(1));
		return new Response(kept as BodyInit | null, { status: kept ? 200 : 404 });
	});
}

test('a film arrives whole, in its last version, and a second time changes nothing', async () => {
	open();
	try {
		await storeBlob(next.ctx, bytes, 'audio/mpeg');
		await next.run('engine.recipe_add', { items: [{ hash: HASH, how }] });
		const shade = { kind: 'program', title: 'Red', category: 'Stone', data: { type: 'shade' } };
		const first = await next.run('engine.create', { id: 'red', ...shade, files: wgsl('0.1') });
		await next.run('engine.edit', { id: 'red', message: 'More', files: wgsl('0.9') });
		const skin = (at: string) => ({ shader: { doc: 'red', at }, params: {} });
		await next.run('engine.create', {
			...{ id: 'place', kind: 'world', title: 'Place' },
			data: {
				...{ seconds: 5, assets: {}, nodes: [], steps: [], sky: { strength: 1 } },
				sun: { height: 30, turn: 10, strength: 3, warmth: 0.3 },
				...{ floor: skin('main') }
			}
		});
		const film = (sounds: object[]) => ({
			world: { doc: 'place', at: 'main' },
			shots: [shot],
			sounds
		});
		await next.run('engine.create', {
			id: 'film',
			kind: 'timeline',
			title: 'Film',
			data: film([])
		});
		await next.run('engine.edit', { id: 'film', message: 'Sound', data: film([hum]) });
		await next.run('engine.edit', {
			...{ id: 'place', message: 'The old red' },
			set: [{ path: 'floor.shader.at', value: first.version }]
		});

		const pack = await next.run('engine.pack', { id: 'film' });
		expect(pack).toMatchObject({ docs: 3, files: 1 });
		expect(await live.run('engine.unpack', { url: pack.url })).toMatchObject({
			...{ left: 0, added: ['film', 'place', 'red'], changed: [], builds: [] }
		});
		const there = await reads(live, 'film');
		expect(there.data).toEqual((await reads(next, 'film')).data);
		expect(await live.run('engine.history', { id: 'film' })).toHaveLength(1);
		// The version a link names is kept under a name of its own, and nothing else of the past is.
		const { at } = (await reads(live, 'place')).data.floor.shader;
		expect((await reads(live, 'red', at)).files).toEqual(wgsl('0.1'));
		expect((await reads(live, 'red')).refs).toHaveLength(2);
		const [recipe] = (await live.run('engine.recipes', { id: 'film' })).recipes;
		expect(recipe).toMatchObject({ hash: HASH, how });
		expect(await live.ctx.files.get(`blobs/${HASH}`)).toEqual(bytes);

		expect(await live.run('engine.unpack', { url: pack.url })).toMatchObject({
			...{ left: 0, added: [], changed: [] }
		});
		// What was worked on here since stays, unless one says otherwise.
		await live.run('engine.edit', { id: 'film', message: 'Here', data: film([]) });
		await next.run('engine.edit', {
			...{ id: 'film', message: 'There' },
			set: [{ path: 'sounds.hum.at', value: 2 }]
		});
		const again = await next.run('engine.pack', { id: 'film' });
		await expect(live.run('engine.unpack', { url: again.url })).rejects.toThrow('film');
		const over = await live.run('engine.unpack', { url: again.url, over: true });
		expect(over.changed).toEqual(['film']);
		expect((await reads(live, 'film')).data.sounds[0].at).toBe(2);
	} finally {
		useNetwork(null);
	}
});

test('only a pack of next is opened, only a whole one, and only by an admin', async () => {
	open();
	try {
		const url = `https://${NEXT_FILES_HOST}/packs/x`;
		await expect(live.run('engine.unpack', { url: 'https://example.org/x' })).rejects.toThrow();
		await expect(live.run('engine.unpack', { url })).rejects.toThrow('404');
		await next.ctx.files.put('packs/x', new TextEncoder().encode('{"docs":1}'), 'application/json');
		await expect(live.run('engine.unpack', { url })).rejects.toThrow('bad_input');
		const guest = live.run('engine.unpack', { url }, live.actors.traveler);
		await expect(guest).rejects.toThrow('forbidden');
	} finally {
		useNetwork(null);
	}
});
