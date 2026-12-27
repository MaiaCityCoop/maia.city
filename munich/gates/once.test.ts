// A picture that has reached the graphics card is not kept a second time in main memory.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import {
	BufferAttribute,
	BufferGeometry,
	DataArrayTexture,
	DataTexture,
	DynamicDrawUsage,
	Group,
	Mesh,
	StaticDrawUsage,
	type Usage
} from 'three';
import { growAll } from '../engine/plants';
import { attributesOf } from '../engine/plants/stand';
import { once, settle } from '../engine/render/once';

test('after the upload the numbers are let go, the size stays', () => {
	const t = once(new DataArrayTexture(new Uint8Array(4 * 4 * 4 * 2), 4, 4, 2));
	expect(t.image.data).not.toBeNull();
	t.onUpdate?.(t);
	expect(t.image.data).toBeNull();
	expect([t.image.width, t.image.height, t.image.depth]).toEqual([4, 4, 2]);
});

test('a picture that was let go says so when somebody wants to change it', () => {
	const t = once(new DataTexture(new Uint8Array(4), 1, 1));
	t.onUpdate?.(t);
	expect(() => {
		t.needsUpdate = true;
	}).toThrow('let go');
});

test('a large shape that stands still lets go of its corners, one that moves keeps them', () => {
	const shape = (usage: Usage) => {
		const a = new BufferAttribute(new Float32Array(300_000), 3).setUsage(usage);
		return { a, mesh: new Mesh(new BufferGeometry().setAttribute('position', a)) };
	};
	const [still, moving] = [shape(StaticDrawUsage), shape(DynamicDrawUsage)];
	settle(new Group().add(still.mesh, moving.mesh));
	for (const { a } of [still, moving]) a.onUploadCallback();
	expect(still.a.array.length).toBe(0);
	expect(still.a.count).toBe(100_000);
	expect(still.mesh.geometry.boundingSphere?.radius).toBe(0);
	expect(() => {
		still.a.needsUpdate = true;
	}).toThrow('let go');
	expect(moving.a.array.length).toBe(300_000);
});

test('a season can dress the trees again after the city has let go of what stands still', () => {
	const { models } = growAll();
	const attributes = attributesOf(models[0]!);
	const shape = new BufferGeometry();
	attributes.slice(0, 6).forEach((a, i) => shape.setAttribute(i ? `a${i}` : 'position', a));
	settle(new Group().add(new Mesh(shape)));
	for (const a of attributes) a.onUploadCallback();
	// Leaves and tints: all a season changes (plants/index.ts, lake/shore/trees.ts).
	for (const k of [3, 4]) {
		expect(() => {
			attributes[k]!.needsUpdate = true;
		}).not.toThrow();
		expect(attributes[k]!.array.length).toBeGreaterThan(0);
	}
});

test('the big pictures of the city are all let go', async () => {
	const kept: string[] = [];
	for await (const f of new Glob('engine/**/*.ts').scan(`${import.meta.dir}/..`)) {
		const text = await Bun.file(`${import.meta.dir}/../${f}`).text();
		if (/new DataArrayTexture\(\s*(pictures|pixels)\(/.test(text) && !text.includes('once('))
			kept.push(f);
	}
	expect(kept).toEqual([]);
});
