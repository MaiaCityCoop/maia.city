// The photographs of a look: how they come into our storage, how a look names them, and in which
// sizes they go to the GPU.
import { expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { sizes } from '../src/lib/engine/pace';
import { useLocal } from './helpers/local';

const { run, actors } = useLocal('engine-picture');
const HASH = 'b'.repeat(64);

test('a picture is kept as ours, and nothing else is taken for one', async () => {
	const type = (is: string) => async () =>
		new Response('wall', { headers: { 'content-type': is } });
	const url = 'https://v3.fal.media/files/a/wall.jpg';
	try {
		useNetwork(type('image/jpeg'));
		const kept = await run('engine.picture', { url });
		expect(kept).toEqual({ picture: expect.stringMatching(/^[0-9a-f]{64}$/), size: 4 });
		await expect(run('engine.sound', { url })).rejects.toThrow('image/jpeg is no sound');
		const elsewhere = run('engine.picture', { url: 'https://example.org/wall.jpg' });
		await expect(elsewhere).rejects.toThrow('fal.media');
		// One that could hold a script.
		useNetwork(type('image/svg+xml'));
		await expect(run('engine.picture', { url })).rejects.toThrow('image/svg+xml is no picture');
		await expect(run('engine.picture', { url }, actors.traveler)).rejects.toThrow('forbidden');
	} finally {
		useNetwork(null);
	}
});

test('a look names its pictures by their hashes, four at most', async () => {
	const look = (id: string, pictures: string[]) =>
		run('engine.create', {
			...{ id, kind: 'program', title: id },
			data: {
				type: 'look',
				passes: [{ id: 'last', file: 'last.wgsl', size: 1, level: 0 }],
				pictures
			},
			files: { 'light.wgsl': 'a', 'last.wgsl': 'b' }
		});
	await look('hall', [HASH, HASH]);
	await expect(look('hall-b', ['wall.jpg'])).rejects.toThrow('pictures.0');
	await expect(look('hall-c', Array(5).fill(HASH))).rejects.toThrow('pictures');
});

test('a picture goes to the GPU in every size down to one pixel, on a phone from a smaller one', () => {
	expect(sizes([8, 4])).toEqual([
		[8, 4],
		[4, 2],
		[2, 1],
		[1, 1]
	]);
	expect(sizes([4096, 2048])).toHaveLength(13);
	expect(sizes([4096, 2048], true)[0]).toEqual([2048, 1024]);
	expect(sizes([10000, 5000])[0]).toEqual([5000, 2500]);
});
