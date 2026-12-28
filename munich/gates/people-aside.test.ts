// A computer has its people made beside the page (engine/aside.ts). What comes back from there has
// gone from one script to another, and there only numbers arrive: no class, and nothing that belongs
// to one. So here it goes the whole way the page goes, with the real script at the other end.
import './folk/measured';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { makeAside } from '../engine/aside';
import { Folded } from '../engine/people/folded';
import { Library, pack } from '../engine/people/library';
import { made } from '../engine/people/made';
import { givePeople } from '../engine/people/measured';
import { read } from '../engine/people/measured/file';
import { headOf } from '../engine/people/models/head';
import { Wardrobe } from '../engine/people/wardrobe';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const bytes = () =>
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer;

test('a computer dresses its people in what was made beside the page', async () => {
	givePeople(bytes());
	await makeAside(read(bytes()));
	const head = made('head-3 closest', () => {
		throw new Error('nobody had made it');
	});
	const here = pack(headOf('closest', 3));
	expect(head.triangles).toBe(here.triangles);
	expect(Buffer.compare(Buffer.from(head.data.buffer), Buffer.from(here.data.buffer))).toBe(0);
	const all = new Library();
	expect(new Wardrobe(all).id('umbrella')).toBeGreaterThan(-1);
	expect(all.texture().image.width).toBeGreaterThan(0);
}, 100_000);

test('a model that somebody has read already can still be sent', () => {
	const own = pack(headOf('closest', 3));
	expect(own.data.length).toBe(own.length);
	const there = Folded.again(structuredClone(own.sent));
	expect(there.same(own)).toBe(true);
	expect(Buffer.compare(Buffer.from(there.data.buffer), Buffer.from(own.data.buffer))).toBe(0);
});
